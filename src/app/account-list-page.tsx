import { redirect } from "next/navigation";
import { connection } from "next/server";
import { listAccounts, withLocalAccountDatabase } from "@/infrastructure/db/accounts";
import { accountDashboardPath } from "./account-paths";
import { AccountSetup } from "./account-setup";

export async function AccountListPage({ openSoleAccount = false }: { openSoleAccount?: boolean }) {
  await connection();
  const accounts = await withLocalAccountDatabase(listAccounts).catch(() => null);
  if (openSoleAccount && accounts?.length === 1) {
    redirect(accountDashboardPath(accounts[0].id));
  }
  return <AccountSetup accounts={accounts} />;
}
