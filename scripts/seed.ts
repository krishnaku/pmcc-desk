import "./load-env";
import { eq } from "drizzle-orm";
import { DEFAULT_DB_URL, connectDatabase } from "@/infrastructure/db/client";
import { brokerAccounts, portfolios } from "@/infrastructure/db/schema";

const demoAccounts = [
  {
    publicId: "9c228939-7fd9-42bb-b6f6-018a2f2e59e7",
    accountName: "Demo account A",
    portfolioNames: ["Core Sectors", "Growth"],
  },
  {
    publicId: "3104e1cb-ef40-4f9e-98b4-7664f5a9f8a0",
    accountName: "Demo account B",
    portfolioNames: ["Long Term"],
  },
];

async function main() {
  const url = process.env.DB_URL ?? DEFAULT_DB_URL;
  if (!url.startsWith("file:")) throw new Error("Run the demo seed against a local database.");

  const { client, db } = await connectDatabase({ url });
  try {
    await db.transaction(async (tx) => {
      for (const { publicId, accountName, portfolioNames } of demoAccounts) {
        await tx.insert(brokerAccounts)
          .values({ publicId, ownerId: "local-owner", accountName })
          .onConflictDoNothing({ target: brokerAccounts.publicId });
        const account = await tx.query.brokerAccounts.findFirst({
          columns: { id: true },
          where: eq(brokerAccounts.publicId, publicId),
        });
        if (!account) throw new Error(`Demo account missing after insert: ${accountName}`);
        await tx.insert(portfolios)
          .values(portfolioNames.map((name) => ({ accountId: account.id, name })))
          .onConflictDoNothing({ target: [portfolios.accountId, portfolios.name] });
      }
    });
    console.log("Demo accounts and portfolios are available.");
  } finally {
    client.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
