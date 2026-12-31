import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export const DEFAULT_DB_URL = "file:./data/pmcc-desk.db";

type DatabaseOptions = {
  url?: string;
  authToken?: string;
};

export async function connectDatabase({
  url = process.env.DB_URL ?? DEFAULT_DB_URL,
  authToken = process.env.TURSO_AUTH_TOKEN,
}: DatabaseOptions = {}) {
  const local = url.startsWith("file:");
  const inMemory = url === "file::memory:";
  if (local && !inMemory && !url.startsWith("file://")) {
    const path = resolve(url.slice("file:".length));
    mkdirSync(dirname(path), { recursive: true });
    url = pathToFileURL(path).href;
  }
  if (!local && !authToken) {
    throw new Error("Set TURSO_AUTH_TOKEN to connect to a remote database.");
  }

  const client = createClient({ url, authToken: local ? undefined : authToken });
  try {
    await client.execute("PRAGMA foreign_keys = ON");
    if (local && !inMemory) {
      await client.execute("PRAGMA journal_mode = WAL");
      await client.execute("PRAGMA busy_timeout = 5000");
    }
  } catch (error) {
    client.close();
    throw error;
  }

  return { client, db: drizzle(client, { schema }) };
}
