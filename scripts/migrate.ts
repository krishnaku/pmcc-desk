import "./load-env";
import { migrate } from "drizzle-orm/libsql/migrator";
import { connectDatabase } from "../src/infrastructure/db/client";

async function main() {
  const { client, db } = await connectDatabase();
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
