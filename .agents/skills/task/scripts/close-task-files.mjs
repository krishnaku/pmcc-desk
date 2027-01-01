import { execFileSync, spawnSync } from "node:child_process";
import console from "node:console";
import { lstatSync, rmSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const [checkout, main, mode] = process.argv.slice(2);
const git = (...args) =>
  execFileSync("git", ["--no-optional-locks", "-C", checkout, ...args], {
    encoding: "utf8",
  });
const list = (...args) => git("ls-files", "-z", ...args).split("\0").filter(Boolean);

const disposableDirectories = new Set([
  ".next/",
  "coverage/",
  "node_modules/",
  "out/",
  "playwright-report/",
  "test-results/",
]);
const disposableFiles = new Set([
  ".idea/dataSources.local.xml",
  ".idea/workspace.xml",
  "next-env.d.ts",
  "tsconfig.tsbuildinfo",
]);

function isTaskDatabase(path) {
  return /^data\/[^/]+\.(?:db|sqlite3?)(?:-(?:wal|shm|journal))?$/.test(path)
    && lstatSync(join(checkout, path)).isFile();
}

function matchesMain(path) {
  if (!lstatSync(join(checkout, path)).isFile()) return false;
  const entry = git("--literal-pathspecs", "ls-tree", "-z", main, "--", path);
  const match = /^(100644|100755) blob ([0-9a-f]+)\t/.exec(entry);
  if (!match) return false;
  const executable = Boolean(lstatSync(join(checkout, path)).mode & 0o100);
  if (executable !== (match[1] === "100755")) return false;
  return git("hash-object", "--no-filters", "--", path).trim() === match[2];
}

const trackedChanges = git("status", "--porcelain=v1", "--untracked-files=no", "--ignore-submodules=none");
if (trackedChanges) {
  console.error(trackedChanges.trimEnd());
  console.error("Blocked: task worktree has staged or unstaged tracked changes.");
  process.exit(1);
}

const ignoredOptions = ["--others", "--ignored", "--exclude-standard"];
const ignored = new Set(list(...ignoredOptions, "--directory")
  .flatMap((path) => /^(?:data|\.idea)\/$/.test(path) || path === ".idea/dataSources/"
    ? list(...ignoredOptions, "--", path)
    : [path]));
const untracked = list("--others", "--exclude-standard");
const approved = [];
const blocked = [];
for (const path of ignored) {
  const allowed = disposableDirectories.has(path) || disposableFiles.has(path)
    || path.startsWith(".idea/dataSources/") || isTaskDatabase(path);
  (allowed ? approved : blocked).push(path);
}
for (const path of untracked) {
  (matchesMain(path) ? approved : blocked).push(path);
}
if (blocked.length) {
  for (const path of blocked) console.error("Preserve " + JSON.stringify(path));
  console.error("Blocked: the worktree contains files outside the cleanup rules.");
  process.exit(1);
}
const databases = approved.filter(isTaskDatabase).map((path) => join(checkout, path));
if (databases.length) {
  const open = spawnSync("lsof", ["-t", ...databases], { encoding: "utf8" });
  if (open.stdout?.trim()) {
    console.error("Blocked: close processes using the task SQLite database before cleanup.");
    process.exit(1);
  }
}

for (const path of approved) {
  console.log("Discard " + JSON.stringify(path));
  if (mode === "--apply") rmSync(join(checkout, path.replace(/\/$/, "")), { recursive: path.endsWith("/") });
}
