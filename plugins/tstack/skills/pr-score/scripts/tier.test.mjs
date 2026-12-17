// Boundary tests for tier.mjs: every case runs the CLI as a subprocess with
// JSON on stdin, so the suite covers the same surface a caller uses.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const TIER = join(dirname(fileURLToPath(import.meta.url)), "tier.mjs");

const run = (input, args = []) => {
  const body = typeof input === "string" ? input : JSON.stringify(input);
  return spawnSync(process.execPath, [TIER, ...args], { input: body, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
};

const runOk = (input, args) => {
  const result = run(input, args);
  assert.equal(result.status, 0, `expected exit 0, stderr: ${result.stderr}`);
  return JSON.parse(result.stdout);
};

// Async variant for tests whose server lives in this process: spawnSync would
// block the event loop and starve the very server the child is calling.
const runAsync = (input) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [TIER]);
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => (stdout += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
    child.stdin.end(JSON.stringify(input));
  });

const runOkAsync = async (input) => {
  const result = await runAsync(input);
  assert.equal(result.status, 0, `expected exit 0, stderr: ${result.stderr}`);
  return JSON.parse(result.stdout);
};

const DOCS_POLICY = [
  "zones:",
  "  - tier: T3",
  '    paths: ["packages/db/migrations/**"]',
  "  - tier: T0",
  '    paths: ["docs/**", "*.md"]',
  "  - tier: T1",
  '    paths: ["src/**"]',
  "",
].join("\n");

// Each case asserts the shipped contract for one engine rule. Inputs use the
// direct policy mode unless the rule needs a real git repo or the GitHub API.
const cases = [
  {
    name: "docs-only change is T0",
    input: { policy: DOCS_POLICY, files: [{ path: "docs/guide.md", additions: 10, deletions: 2 }], pr_changed_files_count: 1 },
    tier: "T0",
  },
  {
    name: "unmatched path falls back to default T2",
    input: { policy: DOCS_POLICY, files: [{ path: "tools/scripts/x.sh", additions: 5 }] },
    tier: "T2",
  },
  {
    name: "rename into docs keeps the higher tier from the old path",
    input: {
      policy: DOCS_POLICY,
      files: [{ path: "docs/x.md", old_path: "packages/db/migrations/x.sql", additions: 1 }],
    },
    tier: "T3",
    check: (out) => assert.equal(out.files[0].old_path, "packages/db/migrations/x.sql"),
  },
  {
    name: "more than 3000 files is T3 even when every file is T0",
    input: {
      policy: DOCS_POLICY,
      files: Array.from({ length: 3001 }, (_, i) => ({ path: `docs/f${i}.md`, additions: 0 })),
    },
    tier: "T3",
  },
  {
    name: "exactly 3000 files is not forced to T3",
    input: {
      policy: DOCS_POLICY,
      files: Array.from({ length: 3000 }, (_, i) => ({ path: `docs/f${i}.md`, additions: 0 })),
    },
    tier: "T0",
  },
  {
    name: "truncated file listing is T3",
    input: { policy: DOCS_POLICY, files: [{ path: "docs/guide.md" }], truncated: true },
    tier: "T3",
    check: (out) => assert.ok(out.reasons.some((r) => r.includes("truncated"))),
  },
  {
    name: "truncated diff is T3",
    input: { policy: DOCS_POLICY, files: [{ path: "docs/guide.md" }], diff_truncated: true },
    tier: "T3",
  },
  {
    name: "unrenderable diff is T3",
    input: { policy: DOCS_POLICY, files: [{ path: "docs/guide.md" }], diff_unrenderable: true },
    tier: "T3",
  },
  {
    name: "diff_unrenderable true wins over diff_truncated false",
    input: {
      policy: DOCS_POLICY,
      files: [{ path: "docs/guide.md" }],
      diff_truncated: false,
      diff_unrenderable: true,
    },
    tier: "T3",
    check: (out) => assert.ok(out.reasons.some((r) => r.includes("diff is truncated or unrenderable"))),
  },
  {
    name: "files_truncated true wins over truncated false",
    input: {
      policy: DOCS_POLICY,
      files: [{ path: "docs/guide.md" }],
      truncated: false,
      files_truncated: true,
    },
    tier: "T3",
    check: (out) => assert.ok(out.reasons.some((r) => r.includes("file listing is truncated"))),
  },
  {
    name: "changed-file count mismatch is T3",
    input: { policy: DOCS_POLICY, files: [{ path: "docs/guide.md" }], pr_changed_files_count: 2 },
    tier: "T3",
    check: (out) => assert.ok(out.reasons.some((r) => r.includes("count mismatch"))),
  },
  {
    name: "matching changed-file count does not force T3",
    input: { policy: DOCS_POLICY, files: [{ path: "docs/guide.md" }], pr_changed_files_count: 1 },
    tier: "T0",
  },
  {
    name: "size over threshold bumps the tier by one",
    input: {
      policy: "size_threshold: 100\nzones:\n  - tier: T1\n    paths: [\"src/**\"]\n",
      files: [{ path: "src/a.ts", additions: 60, deletions: 41 }],
    },
    tier: "T2",
    check: (out) => assert.ok(out.reasons.some((r) => r.includes("bumped from T1 to T2"))),
  },
  {
    name: "size at threshold does not bump",
    input: {
      policy: "size_threshold: 100\nzones:\n  - tier: T1\n    paths: [\"src/**\"]\n",
      files: [{ path: "src/a.ts", additions: 60, deletions: 40 }],
    },
    tier: "T1",
  },
  {
    name: "size bump is capped at T3",
    input: {
      policy: "size_threshold: 1\nzones:\n  - tier: T3\n    paths: [\"src/**\"]\n",
      files: [{ path: "src/a.ts", additions: 50 }],
    },
    tier: "T3",
  },
  {
    name: "added-line pattern raises the file tier",
    input: {
      policy:
        "zones:\n  - tier: T1\n    paths: [\"src/**\"]\nadded_line_patterns:\n  - tier: T3\n    pattern: \"DROP TABLE\"\n",
      files: [{ path: "src/a.ts", added_lines: ["const q = 'x';", "DROP TABLE users;"] }],
    },
    tier: "T3",
    check: (out) => assert.ok(out.files[0].rules.some((r) => r.startsWith("added-line:T3:"))),
  },
  {
    name: "added lines that miss every pattern keep the zone tier",
    input: {
      policy:
        "zones:\n  - tier: T1\n    paths: [\"src/**\"]\nadded_line_patterns:\n  - tier: T3\n    pattern: \"DROP TABLE\"\n",
      files: [{ path: "src/a.ts", added_lines: ["const q = 'x';"] }],
    },
    tier: "T1",
  },
  {
    name: "cleanup refactor on a non-T3 path is T0",
    input: {
      policy: DOCS_POLICY,
      files: [{ path: "src/a.ts", additions: 20 }],
      cleanup_refactor: true,
    },
    tier: "T0",
    check: (out) => assert.ok(out.files[0].rules.includes("cleanup-refactor:T0")),
  },
  {
    name: "cleanup refactor on a policy T3 path stays T3",
    input: {
      policy: DOCS_POLICY,
      files: [{ path: "packages/db/migrations/001.sql", additions: 20 }],
      cleanup_refactor: true,
    },
    tier: "T3",
  },
  {
    name: "cleanup refactor on the policy file itself stays T3",
    input: {
      policy: "zones:\n  - tier: T0\n    paths: [\".factory/**\"]\n",
      files: [{ path: ".factory/risk-tiers.yml", additions: 3 }],
      cleanup_refactor: true,
    },
    tier: "T3",
  },
  {
    name: "PR tier is the highest file tier, never averaged",
    input: {
      policy: DOCS_POLICY,
      files: [
        { path: "docs/a.md" },
        { path: "docs/b.md" },
        { path: "packages/db/migrations/002.sql" },
      ],
    },
    tier: "T3",
    check: (out) => assert.deepEqual(out.files.map((f) => f.tier), ["T0", "T0", "T3"]),
  },
  {
    name: "empty file list is T0",
    input: { policy: DOCS_POLICY, files: [] },
    tier: "T0",
    check: (out) => assert.ok(out.reasons.includes("no changed files")),
  },
  {
    name: "absent policy: unmatched path is T2 and policy_sha is null",
    input: { policy: null, files: [{ path: "src/a.ts", additions: 5 }] },
    tier: "T2",
    check: (out) => {
      assert.equal(out.policy_sha, null);
      assert.ok(out.reasons.some((r) => r.includes("built-in defaults")));
    },
  },
  {
    name: "absent policy: even a docs path is T2 (fail closed)",
    input: { policy: null, files: [{ path: "docs/guide.md", additions: 5 }] },
    tier: "T2",
    check: (out) => assert.equal(out.policy_sha, null),
  },
  {
    name: "files are sorted deterministically in the output",
    input: {
      policy: DOCS_POLICY,
      files: [{ path: "src/z.ts" }, { path: "docs/a.md" }, { path: "src/a.ts" }],
    },
    tier: "T1",
    check: (out) => assert.deepEqual(out.files.map((f) => f.path), ["docs/a.md", "src/a.ts", "src/z.ts"]),
  },
];

for (const { name, input, tier, check } of cases) {
  test(name, () => {
    const out = runOk(input);
    assert.equal(out.tier, tier);
    assert.match(out.policy_sha === null ? "null" : out.policy_sha, /^(null|[0-9a-f]{40})$/);
    if (check) check(out);
  });
}

test("hardcoded policy and gate files are always T3, even under a T0-everything policy", () => {
  const permissive = "zones:\n  - tier: T0\n    paths: [\"**\"]\n";
  const paths = [
    ".factory/risk-tiers.yml",
    ".factory/other.yml",
    ".github/workflows/ci.yml",
    ".greptile/config.yml",
    "AGENTS.md",
    "docs/AGENTS.md",
    "docs/pstack-models.mdc",
    "MODELS.md",
    "sub/MODELS.md",
  ];
  for (const path of paths) {
    const out = runOk({ policy: permissive, files: [{ path, additions: 1 }] });
    assert.equal(out.tier, "T3", path);
    assert.ok(out.files[0].rules.some((r) => r.startsWith("hardcoded:T3:")), path);
  }
});

test("editing the policy file is judged by the base copy, not a caller-supplied head copy", () => {
  // The direct-mode policy stands in for the base copy. A head copy that
  // zoned .factory/** as T0 must not leak in: the path is hardcoded T3.
  const headPolicyWouldSayT0 = "zones:\n  - tier: T0\n    paths: [\".factory/**\"]\n";
  const out = runOk({ policy: headPolicyWouldSayT0, files: [{ path: ".factory/risk-tiers.yml", additions: 9 }] });
  assert.equal(out.tier, "T3");
});

test("rerunning the same input three times gives byte-identical output", () => {
  const input = {
    policy: DOCS_POLICY,
    files: [
      { path: "src/b.ts", old_path: "src/a.ts", additions: 4, deletions: 1, added_lines: ["hello"] },
      { path: "docs/guide.md", additions: 2 },
    ],
    cleanup_refactor: false,
  };
  const digests = [0, 1, 2].map(() => {
    const result = run(input);
    assert.equal(result.status, 0, result.stderr);
    return createHash("sha256").update(result.stdout).digest("hex");
  });
  assert.equal(digests[0], digests[1]);
  assert.equal(digests[1], digests[2]);
});

test("output object keys are sorted at every depth", () => {
  const out = runOk({ policy: DOCS_POLICY, files: [{ path: "docs/a.md", old_path: "docs/b.md" }] });
  assert.deepEqual(Object.keys(out), [...Object.keys(out)].sort());
  assert.deepEqual(Object.keys(out.files[0]), [...Object.keys(out.files[0])].sort());
});

test("invalid inputs fail loudly with a non-zero exit and a stderr message", () => {
  const bad = [
    ["empty stdin", ""],
    ["malformed JSON", "{not json"],
    ["top-level array", "[]"],
    ["unknown top-level field", { policy: null, files: [], surprise: true }],
    ["missing files", { policy: null }],
    ["files not an array", { policy: null, files: "docs/a.md" }],
    ["file without a path", { policy: null, files: [{ additions: 1 }] }],
    ["negative additions", { policy: null, files: [{ path: "a.ts", additions: -1 }] }],
    ["non-integer count", { policy: null, files: [], pr_changed_files_count: 1.5 }],
    ["no policy source", { files: [] }],
    ["conflicting policy sources", { policy: null, repo: "/tmp", base_sha: "a".repeat(40), files: [] }],
    ["repo mode without base_sha", { repo: "/tmp", files: [] }],
    ["bad base_sha", { repo: "/tmp", base_sha: "xyz", files: [] }],
    ["invalid default tier in policy", { policy: "default: T9\n", files: [] }],
    ["tab-indented policy", { policy: "zones:\n\t- tier: T1\n", files: [] }],
    ["unclosed flow sequence in policy", { policy: "zones: [one, two\n", files: [] }],
    ["invalid added-line regex", { policy: "added_line_patterns:\n  - tier: T3\n    pattern: \"[\"\n", files: [] }],
    ["unknown zone-less policy field", { policy: "bogus_field: 1\n", files: [] }],
  ];
  for (const [name, input] of bad) {
    const result = run(input);
    assert.notEqual(result.status, 0, `${name}: expected non-zero exit`);
    assert.match(result.stderr, /^tier\.mjs: error: /, `${name}: stderr was ${JSON.stringify(result.stderr)}`);
    assert.equal(result.stdout, "", `${name}: stdout must stay empty on failure`);
  }
});

test("unknown CLI flag and unreadable --input file fail loudly", () => {
  const unknown = run({ policy: null, files: [] }, ["--nope"]);
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /unknown argument/);

  const missingFile = spawnSync(process.execPath, [TIER, "--input", "/no/such/file.json"], { encoding: "utf8" });
  assert.notEqual(missingFile.status, 0);
  assert.match(missingFile.stderr, /cannot read input file/);

  const help = spawnSync(process.execPath, [TIER, "--help"], { encoding: "utf8" });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage: node tier\.mjs/);
});

// --- git mode: the policy comes from base_sha, never from the working tree ---

const git = (dir, args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();

const initRepo = () => {
  const dir = mkdtempSync(join(tmpdir(), "tier-test-"));
  git(dir, ["init", "-q"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "Tier Test"]);
  return dir;
};

test("git mode reads the policy at base_sha and matches git hash-object", () => {
  const dir = initRepo();
  try {
    const basePolicy = "zones:\n  - tier: T3\n    paths: [\"packages/db/migrations/**\"]\n  - tier: T0\n    paths: [\"docs/**\"]\n";
    mkdirSync(join(dir, ".factory"), { recursive: true });
    writeFileSync(join(dir, ".factory/risk-tiers.yml"), basePolicy);
    git(dir, ["add", "."]);
    git(dir, ["commit", "-q", "-m", "base"]);
    const baseSha = git(dir, ["rev-parse", "HEAD"]);
    const expectedSha = git(dir, ["hash-object", ".factory/risk-tiers.yml"]);

    writeFileSync(join(dir, ".factory/risk-tiers.yml"), "zones:\n  - tier: T3\n    paths: [\"docs/**\"]\n");
    git(dir, ["add", "."]);
    git(dir, ["commit", "-q", "-m", "head redefines tiers"]);

    const docs = runOk({ repo: dir, base_sha: baseSha, files: [{ path: "docs/guide.md", additions: 1 }] });
    assert.equal(docs.tier, "T0", "base policy zones docs as T0; head copy must be ignored");
    assert.equal(docs.policy_sha, expectedSha);

    const selfEdit = runOk({ repo: dir, base_sha: baseSha, files: [{ path: ".factory/risk-tiers.yml", additions: 4 }] });
    assert.equal(selfEdit.tier, "T3");
    assert.equal(selfEdit.policy_sha, expectedSha);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("git mode without a policy file at base_sha reports policy_sha null", () => {
  const dir = initRepo();
  try {
    writeFileSync(join(dir, "README.md"), "hi\n");
    git(dir, ["add", "."]);
    git(dir, ["commit", "-q", "-m", "base"]);
    const baseSha = git(dir, ["rev-parse", "HEAD"]);
    const out = runOk({ repo: dir, base_sha: baseSha, files: [{ path: "src/a.ts", additions: 1 }] });
    assert.equal(out.policy_sha, null);
    assert.equal(out.tier, "T2");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("git mode with a base_sha that is not in the repo fails loudly", () => {
  const dir = initRepo();
  try {
    writeFileSync(join(dir, "README.md"), "hi\n");
    git(dir, ["add", "."]);
    git(dir, ["commit", "-q", "-m", "base"]);
    const result = run({ repo: dir, base_sha: "f".repeat(40), files: [] });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /is not a commit/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- GitHub contents mode, against a local stand-in for the API ---

test("GitHub mode reads the policy at ref=base_sha and maps 404 to null", async () => {
  const servedPolicy = "zones:\n  - tier: T0\n    paths: [\"docs/**\"]\n";
  const requests = [];
  const server = createServer((req, res) => {
    requests.push(req.url);
    if (req.url.includes("contents/.factory/risk-tiers.yml")) {
      if (req.url.includes("ref=" + "a".repeat(40))) {
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end(servedPolicy);
        return;
      }
    }
    res.writeHead(404);
    res.end("not found");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const apiBaseUrl = `http://127.0.0.1:${server.address().port}`;
    const present = await runOkAsync({
      repo_slug: "owner/repo",
      api_base_url: apiBaseUrl,
      base_sha: "a".repeat(40),
      files: [{ path: "docs/guide.md", additions: 1 }],
    });
    assert.equal(present.tier, "T0");
    const expectSha = createHash("sha1");
    const bytes = Buffer.from(servedPolicy);
    expectSha.update(`blob ${bytes.length}\0${servedPolicy}`);
    assert.equal(present.policy_sha, expectSha.digest("hex"));
    assert.ok(requests.some((url) => url.includes("ref=" + "a".repeat(40))));

    const absent = await runOkAsync({
      repo_slug: "owner/repo",
      api_base_url: apiBaseUrl,
      base_sha: "b".repeat(40),
      files: [{ path: "docs/guide.md", additions: 1 }],
    });
    assert.equal(absent.policy_sha, null);
    assert.equal(absent.tier, "T2");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
