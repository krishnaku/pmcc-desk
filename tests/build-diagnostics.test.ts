import { expect, test } from "vitest";
import { hasBuildDiagnostics } from "../scripts/build-diagnostics";

test.each([
  "⚠ Compiled with warnings",
  "\x1b[33mWARN\x1b[0m deprecated option",
  "(node:123) [DEP0001] DeprecationWarning: old API",
  "Warning: invalid configuration",
  "TypeError: failed",
  "Error: failed",
])("rejects build diagnostic %s", (line) => {
  expect(hasBuildDiagnostics(line)).toBe(true);
});

test("accepts a clean build", () => {
  expect(hasBuildDiagnostics("✓ Compiled successfully\nRoute (app)\n┌ ○ /")).toBe(false);
});
