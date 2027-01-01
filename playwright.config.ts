import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const url = "http://127.0.0.1:3100";
// The server and test workers share this path. The server creates and removes it.
process.env.PMCC_PLAYWRIGHT_DB_DIRECTORY ??= join(tmpdir(), "pmcc-playwright-" + randomUUID());

export default defineConfig({
  testDir: "./tests/e2e",
  use: {
    baseURL: url,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: {
    command: "node --import tsx scripts/e2e-server.ts",
    url,
    timeout: 60_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
});
