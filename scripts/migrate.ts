import { loadEnvConfig } from "@next/env";
import { migrate } from "drizzle-orm/libsql/migrator";
import { connectDatabase, DEFAULT_DB_URL } from "@/infrastructure/db/client";

async function main() {
  const localDev = process.argv.includes("--local-dev");
  if (localDev) {
    loadEnvConfig(process.cwd(), true);
  } else {
    await import("./load-env");
  }

  const url = process.env.DB_URL ?? DEFAULT_DB_URL;
  if (localDev && !url.startsWith("file:")) {
    console.log("Skipping automatic migrations for the remote database.");
    return;
  }

  const { client, db } = await connectDatabase({ url });
  try {
    await migrate(db, { migrationsFolder: "drizzle" });
    console.log("Database migrations are up to date.");
  } finally {
    client.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
