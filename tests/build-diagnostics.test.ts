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

test("allows the Next.js cold-cache notice while rejecting other warnings", () => {
  const notice =
    "\x1b[33m⚠\x1b[0m No build cache found. Please configure build caching for faster rebuilds. Read more: https://nextjs.org/docs/messages/no-cache";

  expect(hasBuildDiagnostics(`${notice}\n✓ Compiled successfully`)).toBe(false);
  expect(hasBuildDiagnostics(`${notice}\n⚠ Invalid Next.js config`)).toBe(true);
  expect(hasBuildDiagnostics(`${notice} Error: failed`)).toBe(true);
});
