import { redirect } from "next/navigation";
import { AccountListPage } from "./account-list-page";
import { ACCOUNT_LIST_PATH, accountDashboardPath } from "./account-paths";

const publicUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Home({ searchParams }: PageProps<"/">) {
  const { account, portfolio } = await searchParams;

  if (account !== undefined) {
    if (typeof account !== "string" || !publicUuid.test(account)) redirect(ACCOUNT_LIST_PATH);
    redirect(accountDashboardPath(account, typeof portfolio === "string" ? portfolio : undefined));
  }

  return <AccountListPage openSoleAccount />;
}
