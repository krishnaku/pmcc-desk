import { execFileSync } from "node:child_process";
import { closeSync, lstatSync, openSync, readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";

export function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

export function taskNumber(value) {
  if (!/^\d+(\.\d+)*$/.test(value)) throw new Error("Expected a formal task number such as 1.1");
  return value;
}

function specDirectory(root) {
  const directory = join(root, "specs", "tasks");
  if (realpathSync(directory) !== realpathSync(root) + "/specs/tasks") throw new Error("Expected a local task specification directory");
  return directory;
}

export function existingSpec(root, number) {
  const prefix = `Task-${number}-`;
  const matches = readdirSync(specDirectory(root)).filter(name => name.startsWith(prefix) && name.endsWith(".md"));
  if (matches.length > 1) throw new Error(`Ambiguous specifications for task ${number}`);
  const [filename] = matches;
  if (!filename) return null;
  const path = join(root, "specs", "tasks", filename);
  if (!lstatSync(path).isFile()) throw new Error("Expected a regular task specification file");
  return `specs/tasks/${filename}`;
}

export function specificationTarget(number, title) {
  if (git("symbolic-ref", "-q", "HEAD") !== "refs/heads/main") throw new Error("Run task new from the main checkout");
  const root = git("rev-parse", "--show-toplevel");
  const slug = title.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) throw new Error("The agreed title must produce a lowercase task filename");
  const relative = `specs/tasks/Task-${number}-${slug}.md`;
  const existing = existingSpec(root, number);
  if (existing && existing !== relative) throw new Error(`Task ${number} already has a specification at ${existing}`);
  return { root, relative };
}

export function createEmptySpec(root, relative, number) {
  if (existingSpec(root, number) === relative) return;
  try {
    closeSync(openSync(join(root, relative), "wx"));
  } catch (error) {
    if (error.code !== "EEXIST" || existingSpec(root, number) !== relative) throw error;
  }
}
