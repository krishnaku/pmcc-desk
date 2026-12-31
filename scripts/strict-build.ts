import { spawnSync } from "node:child_process";
import { hasBuildDiagnostics } from "./build-diagnostics";

const build = spawnSync("npm", ["run", "build"], {
  encoding: "utf8",
  maxBuffer: 16 * 1024 * 1024,
});
process.stdout.write(build.stdout ?? "");
process.stderr.write(build.stderr ?? "");
if (build.error) throw build.error;
if (build.status !== 0) {
  process.exitCode = build.status ?? 1;
} else if (hasBuildDiagnostics(build.stdout + "\n" + build.stderr)) {
  console.error("Build emitted a warning or error. Resolve it before review.");
  process.exitCode = 1;
}
