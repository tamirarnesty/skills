#!/usr/bin/env node
// Deterministic risk-tier engine for pr-score. See ../TIERS.md for the policy
// schema, input shape, and engine rules. Pure Node built-ins, zero npm deps.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

const TIERS = ["T0", "T1", "T2", "T3"];
const MAX_FILES = 3000;
const POLICY_PATH = ".factory/risk-tiers.yml";

class TierError extends Error {}

const fail = (message) => {
  throw new TierError(message);
};

// ---------- deterministic JSON ----------

export const sortKeysDeep = (value) => {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value !== null && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = sortKeysDeep(value[key]);
    return out;
  }
  return value;
};

export const stableStringify = (value) => `${JSON.stringify(sortKeysDeep(value), null, 2)}\n`;

export const blobSha = (bytes) => {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const hash = createHash("sha1");
  hash.update(`blob ${buf.length}\0`);
  hash.update(buf);
  return hash.digest("hex");
};

// ---------- YAML subset parser ----------

const stripComment = (line) => {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inDouble) {
      if (ch === "\\") i++;
      else if (ch === '"') inDouble = false;
    } else if (inSingle) {
      if (ch === "'") {
        if (line[i + 1] === "'") i++;
        else inSingle = false;
      }
    } else if (ch === '"') inDouble = true;
    else if (ch === "'") inSingle = true;
    else if (ch === "#" && (i === 0 || line[i - 1] === " " || line[i - 1] === "\t")) {
      return line.slice(0, i);
    }
  }
  return line;
};

const splitTopLevel = (text, lineNo) => {
  const parts = [];
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inDouble) {
      if (ch === "\\") i++;
      else if (ch === '"') inDouble = false;
    } else if (inSingle) {
      if (ch === "'") {
        if (text[i + 1] === "'") i++;
        else inSingle = false;
      }
    } else if (ch === '"') inDouble = true;
    else if (ch === "'") inSingle = true;
    else if (ch === "[" || ch === "{") depth++;
    else if (ch === "]" || ch === "}") {
      depth--;
      if (depth < 0) fail(`line ${lineNo}: unbalanced flow collection`);
    } else if (ch === "," && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  if (inSingle || inDouble) fail(`line ${lineNo}: unterminated quoted scalar`);
  if (depth !== 0) fail(`line ${lineNo}: unbalanced flow collection`);
  parts.push(text.slice(start));
  return parts;
};

const parseDoubleQuoted = (text, lineNo) => {
  try {
    return JSON.parse(text);
  } catch {
    fail(`line ${lineNo}: malformed double-quoted scalar`);
  }
};

const parseScalar = (text, lineNo) => {
  const value = text.trim();
  if (value === "") return null;
  if (value.startsWith("[")) {
    if (!value.endsWith("]")) fail(`line ${lineNo}: unterminated flow sequence`);
    const inner = value.slice(1, -1).trim();
    if (inner === "") return [];
    return splitTopLevel(inner, lineNo).map((part) => parseScalar(part, lineNo));
  }
  if (value.startsWith("{")) {
    if (!value.endsWith("}")) fail(`line ${lineNo}: unterminated flow mapping`);
    const inner = value.slice(1, -1).trim();
    const out = {};
    if (inner === "") return out;
    for (const part of splitTopLevel(inner, lineNo)) {
      const entry = splitKey(part.trim(), lineNo);
      if (!entry) fail(`line ${lineNo}: malformed flow mapping entry '${part.trim()}'`);
      out[entry.key] = parseScalar(entry.rest, lineNo);
    }
    return out;
  }
  if (value.startsWith('"')) return parseDoubleQuoted(value, lineNo);
  if (value.startsWith("'")) {
    if (value.length < 2 || !value.endsWith("'")) fail(`line ${lineNo}: unterminated single-quoted scalar`);
    return value.slice(1, -1).replace(/''/g, "'");
  }
  if (value === "null" || value === "Null" || value === "NULL" || value === "~") return null;
  if (value === "true" || value === "True" || value === "TRUE") return true;
  if (value === "false" || value === "False" || value === "FALSE") return false;
  if (/^-?\d+$/.test(value)) return Number.parseInt(value, 10);
  if (/^-?\d+\.\d+$/.test(value)) return Number.parseFloat(value);
  return value;
};

// Returns {key, rest} when text is a mapping entry "key: value" or "key:".
const splitKey = (content, lineNo) => {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (inDouble) {
      if (ch === "\\") i++;
      else if (ch === '"') inDouble = false;
    } else if (inSingle) {
      if (ch === "'") inSingle = false;
    } else if (ch === '"') inDouble = true;
    else if (ch === "'") inSingle = true;
    else if (ch === ":") {
      const after = content[i + 1];
      if (after === undefined || after === " " || after === "\t") {
        const rawKey = content.slice(0, i).trim();
        if (rawKey === "") fail(`line ${lineNo}: empty mapping key`);
        let key = rawKey;
        if (rawKey.startsWith('"')) key = parseDoubleQuoted(rawKey, lineNo);
        else if (rawKey.startsWith("'")) key = parseScalar(rawKey, lineNo);
        return { key: String(key), rest: content.slice(i + 1).trim() };
      }
    }
  }
  return null;
};

export const parseYaml = (text) => {
  const tokens = [];
  const rawLines = String(text).split(/\r?\n/);
  rawLines.forEach((raw, index) => {
    const lineNo = index + 1;
    if (/^[ \t]*/.exec(raw)[0].includes("\t")) fail(`line ${lineNo}: tab indentation is not valid YAML`);
    const stripped = stripComment(raw).replace(/\s+$/, "");
    if (stripped.trim() === "") return;
    const indent = stripped.length - stripped.trimStart().length;
    tokens.push({ indent, content: stripped.trim(), lineNo });
  });
  if (tokens.length === 0) return null;

  let pos = 0;
  const peek = () => tokens[pos];
  const isSequenceItem = (tok) => tok.content === "-" || tok.content.startsWith("- ");

  const parseBlock = (minIndent) => {
    const tok = peek();
    if (!tok || tok.indent < minIndent) return null;
    if (isSequenceItem(tok)) return parseSequence(tok.indent);
    if (splitKey(tok.content, tok.lineNo)) return parseMapping(tok.indent);
    pos++;
    return parseScalar(tok.content, tok.lineNo);
  };

  const parseMapping = (indent) => {
    const out = {};
    while (peek() && peek().indent === indent && !isSequenceItem(peek())) {
      const tok = peek();
      const entry = splitKey(tok.content, tok.lineNo);
      if (!entry) fail(`line ${tok.lineNo}: expected 'key: value', got '${tok.content}'`);
      if (Object.prototype.hasOwnProperty.call(out, entry.key)) {
        fail(`line ${tok.lineNo}: duplicate key '${entry.key}'`);
      }
      pos++;
      if (entry.rest !== "") {
        out[entry.key] = parseScalar(entry.rest, tok.lineNo);
      } else {
        const next = peek();
        if (!next) out[entry.key] = null;
        else if (next.indent > indent) out[entry.key] = parseBlock(next.indent);
        else if (next.indent === indent && isSequenceItem(next)) out[entry.key] = parseSequence(indent);
        else out[entry.key] = null;
      }
    }
    return out;
  };

  const parseSequence = (indent) => {
    const out = [];
    while (peek() && peek().indent === indent && isSequenceItem(peek())) {
      const tok = peek();
      const after = tok.content === "-" ? "" : tok.content.slice(1).trimStart();
      if (after === "") {
        pos++;
        const next = peek();
        out.push(next && next.indent > indent ? parseBlock(next.indent) : null);
      } else if (isSequenceItem({ content: after })) {
        fail(`line ${tok.lineNo}: nested sequence on one line is not supported`);
      } else if (splitKey(after, tok.lineNo)) {
        const offset = tok.content.indexOf(after);
        tok.indent = indent + offset;
        tok.content = after;
        out.push(parseMapping(tok.indent));
      } else {
        pos++;
        out.push(parseScalar(after, tok.lineNo));
      }
    }
    return out;
  };

  const value = parseBlock(tokens[0].indent);
  if (pos !== tokens.length) {
    fail(`line ${tokens[pos].lineNo}: unexpected indentation or content`);
  }
  return value;
};

// ---------- globs ----------

const globToRegExp = (pattern) => {
  let src = "^";
  let i = 0;
  while (i < pattern.length) {
    const ch = pattern[i];
    if (ch === "*") {
      if (pattern[i + 1] === "*") {
        if (pattern[i + 2] === "/") {
          src += "(?:.*/)?";
          i += 3;
        } else {
          src += ".*";
          i += 2;
        }
      } else {
        src += "[^/]*";
        i++;
      }
    } else if (ch === "?") {
      src += "[^/]";
      i++;
    } else if (ch === "[") {
      const close = pattern.indexOf("]", i + 1);
      if (close === -1) fail(`policy: unterminated character class in glob '${pattern}'`);
      let body = pattern.slice(i + 1, close);
      if (body.startsWith("!")) body = `^${body.slice(1)}`;
      src += `[${body}]`;
      i = close + 1;
    } else if (ch === "{") {
      let depth = 1;
      let j = i + 1;
      while (j < pattern.length && depth > 0) {
        if (pattern[j] === "{") depth++;
        else if (pattern[j] === "}") depth--;
        j++;
      }
      if (depth !== 0) fail(`policy: unterminated alternation in glob '${pattern}'`);
      const inner = pattern.slice(i + 1, j - 1);
      const alternatives = splitTopLevel(inner, 0).map((part) => globToRegExpSource(part.trim()));
      src += `(?:${alternatives.join("|")})`;
      i = j;
    } else {
      src += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      i++;
    }
  }
  return new RegExp(`${src}$`);
};

const globToRegExpSource = (pattern) => globToRegExp(pattern).source.slice(1, -1);

const normalizePath = (value, label) => {
  if (typeof value !== "string" || value.trim() === "") fail(`${label} must be a non-empty string`);
  let path = value.replace(/\\/g, "/").trim();
  while (path.startsWith("./")) path = path.slice(2);
  path = path.replace(/^\/+/, "");
  if (path === "" || path.includes("\0")) fail(`${label} '${value}' is not a valid path`);
  return path;
};

const matchGlob = (pattern, path) => {
  const normalizedPattern = pattern.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\//, "");
  const regex = globToRegExp(normalizedPattern);
  if (!normalizedPattern.includes("/")) {
    const basename = path.slice(path.lastIndexOf("/") + 1);
    return regex.test(basename);
  }
  return regex.test(path);
};

// ---------- policy ----------

const tierOf = (value, label) => {
  if (typeof value !== "string") fail(`policy: ${label} must be one of T0, T1, T2, T3`);
  const tier = value.trim().toUpperCase();
  if (!TIERS.includes(tier)) fail(`policy: ${label} '${value}' is not one of T0, T1, T2, T3`);
  return tier;
};

const stringList = (value, label) => {
  if (value === undefined || value === null) return [];
  const list = Array.isArray(value) ? value : [value];
  for (const item of list) {
    if (typeof item !== "string" || item.trim() === "") fail(`policy: ${label} entries must be non-empty strings`);
  }
  return list;
};

export const normalizePolicy = (raw) => {
  const empty = { defaultTier: "T2", sizeThreshold: null, zones: [], addedLinePatterns: [] };
  if (raw === null || raw === undefined) return empty;
  if (typeof raw !== "object" || Array.isArray(raw)) fail(`policy: root must be a mapping`);
  const allowed = new Set(["default", "default_tier", "size_threshold", "size_threshold_lines", "zones", "added_line_patterns"]);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) fail(`policy: unknown top-level field '${key}'`);
  }
  const defaultTier = tierOf(raw.default ?? raw.default_tier ?? "T2", "default tier");

  let sizeThreshold = raw.size_threshold ?? raw.size_threshold_lines ?? null;
  if (sizeThreshold !== null) {
    if (typeof sizeThreshold === "string" && /^\d+$/.test(sizeThreshold.trim())) {
      sizeThreshold = Number.parseInt(sizeThreshold.trim(), 10);
    }
    if (typeof sizeThreshold !== "number" || !Number.isInteger(sizeThreshold) || sizeThreshold <= 0) {
      fail(`policy: size_threshold must be a positive integer`);
    }
  }

  const rawZones = raw.zones ?? [];
  const zoneEntries = [];
  if (Array.isArray(rawZones)) {
    rawZones.forEach((zone, index) => zoneEntries.push([`zones[${index}]`, zone]));
  } else if (typeof rawZones === "object") {
    for (const [name, zone] of Object.entries(rawZones)) zoneEntries.push([`zones.${name}`, zone]);
  } else {
    fail(`policy: zones must be a list or a mapping`);
  }
  const zones = zoneEntries.map(([label, zone]) => {
    if (typeof zone !== "object" || zone === null || Array.isArray(zone)) {
      fail(`policy: ${label} must be a mapping with tier and paths`);
    }
    const tier = tierOf(zone.tier, `${label} tier`);
    const paths = stringList(zone.paths ?? zone.patterns ?? zone.globs ?? zone.include, `${label} paths`);
    if (paths.length === 0) fail(`policy: ${label} has no paths`);
    for (const glob of paths) globToRegExp(glob.replace(/^\.\//, "").replace(/^\//, ""));
    return { tier, paths };
  });

  const rawPatterns = raw.added_line_patterns ?? [];
  const patternEntries = [];
  if (Array.isArray(rawPatterns)) {
    rawPatterns.forEach((entry, index) => patternEntries.push([`added_line_patterns[${index}]`, entry, null]));
  } else if (typeof rawPatterns === "object") {
    for (const [pattern, entry] of Object.entries(rawPatterns)) patternEntries.push([`added_line_patterns['${pattern}']`, entry, pattern]);
  } else {
    fail(`policy: added_line_patterns must be a list or a mapping`);
  }
  const addedLinePatterns = patternEntries.map(([label, entry, mapPattern]) => {
    let pattern;
    let tierValue;
    if (typeof entry === "string" && mapPattern === null) {
      fail(`policy: ${label} is a bare string; give it a tier: [{ tier: T3, pattern: "..." }]`);
    } else if (typeof entry === "string") {
      pattern = mapPattern;
      tierValue = entry;
    } else if (typeof entry === "object" && entry !== null && !Array.isArray(entry)) {
      pattern = entry.pattern ?? entry.regex ?? mapPattern;
      tierValue = entry.tier;
    } else {
      fail(`policy: ${label} must be a mapping with tier and pattern`);
    }
    if (typeof pattern !== "string" || pattern === "") fail(`policy: ${label} pattern must be a non-empty string`);
    const tier = tierOf(tierValue, `${label} tier`);
    let regex;
    try {
      regex = new RegExp(pattern);
    } catch {
      fail(`policy: ${label} pattern '${pattern}' is not a valid regular expression`);
    }
    return { tier, pattern, regex };
  });

  return { defaultTier, sizeThreshold, zones, addedLinePatterns };
};

export const parsePolicy = (text) => normalizePolicy(parseYaml(text));

// ---------- hardcoded T3 paths ----------

const hardcodedRule = (path) => {
  const basename = path.slice(path.lastIndexOf("/") + 1);
  if (path === POLICY_PATH || path.startsWith(".factory/")) return `hardcoded:T3:${POLICY_PATH}**`;
  if (path.startsWith(".github/workflows/")) return "hardcoded:T3:.github/workflows/**";
  if (path.startsWith(".greptile/")) return "hardcoded:T3:.greptile/**";
  if (basename === "AGENTS.md") return "hardcoded:T3:AGENTS.md";
  if (basename === "MODELS.md") return "hardcoded:T3:**/MODELS.md";
  if (basename.endsWith("pstack-models.mdc")) return "hardcoded:T3:**/*pstack-models.mdc";
  return null;
};

// ---------- input validation ----------

const KNOWN_INPUT_KEYS = new Set([
  "base_sha", "policy", "repo", "repo_slug", "api_base_url", "files", "changed_files",
  "pr_changed_files_count", "changed_files_count", "truncated", "files_truncated",
  "diff_truncated", "truncated_diff", "diff_unrenderable", "unrenderable_diff", "cleanup_refactor",
]);

const booleanFlag = (value, label) => {
  if (value === undefined || value === null) return false;
  if (typeof value !== "boolean") fail(`input: '${label}' must be a boolean`);
  return value;
};

const countValue = (value, label) => {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    fail(`input: '${label}' must be a non-negative integer`);
  }
  return value;
};

const normalizeFile = (entry, label) => {
  let file;
  if (typeof entry === "string") file = { path: entry };
  else if (typeof entry === "object" && entry !== null && !Array.isArray(entry)) file = entry;
  else fail(`input: ${label} must be a string or an object`);
  const allowed = new Set(["path", "old_path", "added_lines", "additions", "deletions", "changed_lines", "changes", "cleanup_refactor"]);
  for (const key of Object.keys(file)) {
    if (!allowed.has(key)) fail(`input: ${label} has unknown field '${key}'`);
  }
  const path = normalizePath(file.path, `${label} path`);
  let oldPath = null;
  if (file.old_path !== undefined && file.old_path !== null) {
    const normalized = normalizePath(file.old_path, `${label} old_path`);
    if (normalized !== path) oldPath = normalized;
  }
  let addedLines = [];
  if (file.added_lines !== undefined && file.added_lines !== null) {
    if (!Array.isArray(file.added_lines) || file.added_lines.some((line) => typeof line !== "string")) {
      fail(`input: ${label} added_lines must be an array of strings`);
    }
    addedLines = file.added_lines;
  }
  const additions = countValue(file.additions, `${label} additions`) ?? 0;
  const deletions = countValue(file.deletions, `${label} deletions`) ?? 0;
  const changedLines = countValue(file.changed_lines ?? file.changes, `${label} changed_lines`);
  const totalLines = changedLines !== null ? changedLines : additions + deletions;
  return {
    path,
    oldPath,
    addedLines,
    totalLines,
    cleanupRefactor: file.cleanup_refactor === undefined ? null : booleanFlag(file.cleanup_refactor, `${label} cleanup_refactor`),
  };
};

export const normalizeInput = (input) => {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    fail(`input must be a JSON object`);
  }
  for (const key of Object.keys(input)) {
    if (!KNOWN_INPUT_KEYS.has(key)) fail(`input: unknown field '${key}'`);
  }
  const rawFiles = input.files ?? input.changed_files;
  if (rawFiles === undefined) fail(`input: 'files' is required (pass an array, possibly empty)`);
  if (!Array.isArray(rawFiles)) fail(`input: 'files' must be an array`);
  const files = rawFiles.map((entry, index) => normalizeFile(entry, `files[${index}]`));
  const prCount = countValue(input.pr_changed_files_count ?? input.changed_files_count, "pr_changed_files_count");
  const baseSha = input.base_sha ?? null;
  if (baseSha !== null && (typeof baseSha !== "string" || !/^[0-9a-f]{40}$/.test(baseSha))) {
    fail(`input: 'base_sha' must be a full 40-character lowercase hex SHA`);
  }
  return {
    baseSha,
    files,
    prCount,
    truncated:
      booleanFlag(input.truncated, "truncated") || booleanFlag(input.files_truncated, "files_truncated"),
    diffBad:
      booleanFlag(input.diff_truncated, "diff_truncated") ||
      booleanFlag(input.truncated_diff, "truncated_diff") ||
      booleanFlag(input.diff_unrenderable, "diff_unrenderable") ||
      booleanFlag(input.unrenderable_diff, "unrenderable_diff"),
    cleanupRefactor: booleanFlag(input.cleanup_refactor, "cleanup_refactor"),
  };
};

// ---------- engine ----------

const bumpTier = (tier) => TIERS[Math.min(TIERS.indexOf(tier) + 1, TIERS.length - 1)];
const maxTier = (tiers) => tiers.reduce((best, tier) => (TIERS.indexOf(tier) > TIERS.indexOf(best) ? tier : best), "T0");

const classifyFile = (file, policy, prCleanupRefactor) => {
  const rules = [];
  const matchedTiers = [];
  const candidates = file.oldPath ? [file.oldPath, file.path] : [file.path];

  for (const candidate of candidates) {
    const hardcoded = hardcodedRule(candidate);
    if (hardcoded) {
      if (!rules.includes(hardcoded)) rules.push(hardcoded);
      matchedTiers.push("T3");
    }
    for (const zone of policy.zones) {
      for (const glob of zone.paths) {
        if (matchGlob(glob, candidate)) {
          const rule = `zone:${zone.tier}:${glob}`;
          if (!rules.includes(rule)) rules.push(rule);
          matchedTiers.push(zone.tier);
        }
      }
    }
  }

  for (const entry of policy.addedLinePatterns) {
    if (file.addedLines.some((line) => entry.regex.test(line))) {
      const rule = `added-line:${entry.tier}:${entry.pattern}`;
      if (!rules.includes(rule)) rules.push(rule);
      matchedTiers.push(entry.tier);
    }
  }

  let tier;
  if (matchedTiers.length > 0) {
    tier = maxTier(matchedTiers);
  } else {
    tier = policy.defaultTier;
    rules.push(`default:${tier}`);
  }

  const cleanup = file.cleanupRefactor ?? prCleanupRefactor;
  if (cleanup) {
    if (tier === "T3") {
      rules.push("cleanup-refactor:ignored");
    } else {
      tier = "T0";
      rules.push("cleanup-refactor:T0");
    }
  }

  const out = { path: file.path, tier, rules };
  if (file.oldPath) out.old_path = file.oldPath;
  return out;
};

export const computeTier = (normalizedInput, policy, policySha) => {
  const { files, prCount, truncated, diffBad, cleanupRefactor } = normalizedInput;
  const policyPresent = policySha !== null;

  const classified = files.map((file) => classifyFile(file, policy, cleanupRefactor));
  classified.sort((a, b) => {
    if (a.path !== b.path) return a.path < b.path ? -1 : 1;
    const aOld = a.old_path ?? "";
    const bOld = b.old_path ?? "";
    return aOld < bOld ? -1 : aOld > bOld ? 1 : 0;
  });

  const reasons = [];
  let forced = false;
  if (files.length > MAX_FILES) {
    reasons.push(`file listing exceeds ${MAX_FILES} files (${files.length})`);
    forced = true;
  }
  if (truncated) {
    reasons.push("file listing is truncated");
    forced = true;
  }
  if (diffBad) {
    reasons.push("diff is truncated or unrenderable");
    forced = true;
  }
  if (prCount !== null && prCount !== files.length) {
    reasons.push(`changed-file count mismatch: listing has ${files.length} files, PR reports ${prCount}`);
    forced = true;
  }
  if (!policyPresent) {
    reasons.push(`no ${POLICY_PATH} at base_sha; built-in defaults applied`);
  }

  let tier = classified.length > 0 ? maxTier(classified.map((f) => f.tier)) : "T0";
  if (classified.length === 0 && !forced) {
    reasons.push("no changed files");
  }

  let bumped = false;
  if (!forced && policy.sizeThreshold !== null) {
    const totalLines = files.reduce((sum, file) => sum + file.totalLines, 0);
    if (totalLines > policy.sizeThreshold) {
      const next = bumpTier(tier);
      if (next !== tier) {
        reasons.push(
          `total changed lines ${totalLines} exceeds size_threshold ${policy.sizeThreshold}; tier bumped from ${tier} to ${next}`,
        );
        tier = next;
        bumped = true;
      }
    }
  }
  if (!forced && !bumped && classified.length > 0) {
    const top = classified.find((f) => f.tier === maxTier(classified.map((x) => x.tier)));
    reasons.push(`highest file tier is ${tier} (${top.path})`);
  }
  if (forced) tier = "T3";

  return { files: classified, policy_sha: policySha, reasons, tier };
};

// ---------- policy sources ----------

const readPolicyFromGit = (repo, baseSha) => {
  if (typeof repo !== "string" || repo === "") fail(`input: 'repo' must be a non-empty path string`);
  try {
    execFileSync("git", ["-C", repo, "rev-parse", "--git-dir"], { stdio: "ignore" });
  } catch {
    fail(`cannot read policy: '${repo}' is not a git repository`);
  }
  try {
    execFileSync("git", ["-C", repo, "rev-parse", "--verify", `${baseSha}^{commit}`], { stdio: "ignore" });
  } catch {
    fail(`cannot read policy: base_sha '${baseSha}' is not a commit in '${repo}'`);
  }
  let exists = true;
  try {
    execFileSync("git", ["-C", repo, "cat-file", "-e", `${baseSha}:${POLICY_PATH}`], { stdio: "ignore" });
  } catch {
    exists = false;
  }
  if (!exists) return null;
  try {
    return execFileSync("git", ["-C", repo, "show", `${baseSha}:${POLICY_PATH}`], { maxBuffer: 64 * 1024 * 1024 });
  } catch (err) {
    fail(`cannot read policy at base_sha: ${String(err.stderr ?? err.message).trim()}`);
  }
};

const readPolicyFromGitHub = async (slug, baseSha, apiBaseUrl) => {
  if (typeof slug !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(slug)) {
    fail(`input: 'repo_slug' must look like 'owner/name'`);
  }
  let base;
  try {
    base = new URL(apiBaseUrl ?? "https://api.github.com");
  } catch {
    fail(`input: 'api_base_url' is not a valid URL`);
  }
  if (base.protocol !== "https:" && base.protocol !== "http:") fail(`input: 'api_base_url' must use http or https`);
  const url = `${base.origin}${base.pathname.replace(/\/$/, "")}/repos/${slug}/contents/${POLICY_PATH}?ref=${baseSha}`;
  const headers = { Accept: "application/vnd.github.raw" };
  const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(url, { headers });
  } catch (err) {
    fail(`cannot read policy from GitHub: ${err.message}`);
  }
  if (response.status === 404) return null;
  if (!response.ok) fail(`cannot read policy from GitHub: HTTP ${response.status} for ${slug} at ${baseSha}`);
  return Buffer.from(await response.arrayBuffer());
};

// Returns {policyText: Buffer|null} where null means the policy file is absent.
const resolvePolicy = async (input) => {
  const hasPolicyField = Object.prototype.hasOwnProperty.call(input, "policy");
  const hasRepo = input.repo !== undefined && input.repo !== null;
  const hasSlug = input.repo_slug !== undefined && input.repo_slug !== null;
  const sources = [hasPolicyField, hasRepo, hasSlug].filter(Boolean).length;
  if (sources === 0) {
    fail(`no policy source: pass exactly one of 'policy' (direct text or null), 'repo' with 'base_sha', or 'repo_slug' with 'base_sha'`);
  }
  if (sources > 1) fail(`conflicting policy sources: pass exactly one of 'policy', 'repo', or 'repo_slug'`);

  if (hasPolicyField) {
    if (input.policy === null) return null;
    if (typeof input.policy !== "string") fail(`input: 'policy' must be a string or null`);
    return Buffer.from(input.policy, "utf8");
  }
  if (typeof input.base_sha !== "string" || !/^[0-9a-f]{40}$/.test(input.base_sha)) {
    fail(`input: 'base_sha' (full 40-character lowercase hex SHA) is required with 'repo' or 'repo_slug'`);
  }
  if (hasRepo) return readPolicyFromGit(input.repo, input.base_sha);
  return readPolicyFromGitHub(input.repo_slug, input.base_sha, input.api_base_url);
};

// ---------- CLI ----------

const USAGE = `Usage: node tier.mjs [--input <path|->] [--repo <dir>] [--base-sha <sha>] [--repo-slug <owner/name>] [--policy-file <path>]

Reads a JSON input object from stdin (or --input) and writes the deterministic
tier object as JSON to stdout. Exit code is non-zero with a message on stderr
when the input is invalid, a required argument is missing, or the policy at
base_sha is unreadable or malformed. See TIERS.md for the input shape.`;

const parseArgs = (argv) => {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--input" || arg === "--repo" || arg === "--base-sha" || arg === "--repo-slug" || arg === "--policy-file") {
      const value = argv[++i];
      if (value === undefined) fail(`missing value for ${arg}`);
      opts[arg.slice(2)] = value;
    } else {
      fail(`unknown argument '${arg}'\n${USAGE}`);
    }
  }
  return opts;
};

const readStdin = () => readFileSync(0, "utf8");

const main = async () => {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write(`${USAGE}\n`);
    return;
  }

  let raw;
  if (opts.input !== undefined && opts.input !== "-") {
    try {
      raw = readFileSync(opts.input, "utf8");
    } catch (err) {
      fail(`cannot read input file '${opts.input}': ${err.message}`);
    }
  } else {
    raw = readStdin();
  }
  if (raw.trim() === "") fail(`no input: pass a JSON object on stdin or with --input <path>`);
  let input;
  try {
    input = JSON.parse(raw);
  } catch (err) {
    fail(`input is not valid JSON: ${err.message}`);
  }

  if (opts.repo !== undefined) input.repo = opts.repo;
  if (opts["base-sha"] !== undefined) input.base_sha = opts["base-sha"];
  if (opts["repo-slug"] !== undefined) input.repo_slug = opts["repo-slug"];

  let policyBytes;
  if (opts["policy-file"] !== undefined) {
    if (Object.prototype.hasOwnProperty.call(input, "policy") || input.repo !== undefined || input.repo_slug !== undefined) {
      fail(`conflicting policy sources: --policy-file cannot be combined with 'policy', 'repo', or 'repo_slug' in the input`);
    }
    try {
      policyBytes = readFileSync(opts["policy-file"]);
    } catch (err) {
      fail(`cannot read policy file '${opts["policy-file"]}': ${err.message}`);
    }
  } else {
    policyBytes = await resolvePolicy(input);
  }

  const normalized = normalizeInput(input);
  const policyPresent = policyBytes !== null;
  const policy = policyPresent ? parsePolicy(policyBytes.toString("utf8")) : normalizePolicy(null);
  const policySha = policyPresent ? blobSha(policyBytes) : null;
  process.stdout.write(stableStringify(computeTier(normalized, policy, policySha)));
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (isMain) {
  main().catch((err) => {
    const message = err instanceof TierError ? err.message : (err?.message ?? String(err));
    process.stderr.write(`tier.mjs: error: ${message}\n`);
    process.exitCode = 1;
  });
}
