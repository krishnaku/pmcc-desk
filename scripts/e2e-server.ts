import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { connectDatabase } from "@/infrastructure/db/client";

async function main() {
  const directory = process.env.PMCC_PLAYWRIGHT_DB_DIRECTORY;
  if (!directory) throw new Error("Start the browser test server with the Playwright configuration.");
  await mkdir(directory, { mode: 0o700 });
  const url = "file:" + join(directory, "workbench.db");
  try {
    const { client, db } = await connectDatabase({ url });
    try {
      await migrate(db, { migrationsFolder: "drizzle" });
    } finally {
      client.close();
    }

    const mode = process.env.PMCC_E2E_USE_BUILD === "1" ? "start" : "dev";
    const server = spawn(process.execPath, [
      "node_modules/next/dist/bin/next", mode, "--hostname", "127.0.0.1", "--port", "3100",
    ], {
      env: { ...process.env, DB_URL: url },
      stdio: "inherit",
    });
    const shutdown = () => server.kill("SIGTERM");
    process.on("SIGTERM", shutdown);
    try {
      const [code] = await once(server, "exit");
      process.exitCode = code ?? 1;
    } finally {
      process.off("SIGTERM", shutdown);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
