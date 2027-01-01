import { MAX_ACCOUNT_NAME_LENGTH, isBrokerage, type AccountResponse } from "@/domain/accounts";
import { createAccount, listAccounts, withLocalAccountDatabase } from "@/infrastructure/db/accounts";

const headers = { "Cache-Control": "no-store" };

function json<Data>(body: AccountResponse<Data>, status: number) {
  return Response.json(body, { status, headers });
}

function invalidRequest(field: string, message: string) {
  return json({ ok: false, error: { code: "INVALID_REQUEST", message, issues: [{ field, message }] } }, 400);
}

function unavailable(message: string) {
  return json({ ok: false, error: { code: "ACCOUNT_STORAGE_UNAVAILABLE", message, issues: [] } }, 503);
}

export async function GET() {
  try {
    return json({ ok: true, data: await withLocalAccountDatabase(listAccounts) }, 200);
  } catch {
    return unavailable("Could not load brokerage accounts. Try again.");
  }
}

export async function POST(request: Request) {
  const mediaType = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    return invalidRequest("body", "Send the account details as JSON.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidRequest("body", "Send a valid JSON object.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return invalidRequest("body", "Send a JSON object with the brokerage and optional account name.");
  }

  const fields = body as Record<string, unknown>;
  const unknownField = Object.keys(fields).find((field) => field !== "brokerage" && field !== "accountName");
  if (unknownField !== undefined) {
    return invalidRequest(unknownField, "Send only the brokerage and optional account name.");
  }
  const { brokerage, accountName } = fields;
  if (!isBrokerage(brokerage)) {
    return invalidRequest("brokerage", "Choose Tastytrade, Schwab or Other.");
  }
  if (accountName !== undefined &&
    (typeof accountName !== "string" || !accountName.trim() || accountName.trim().length > MAX_ACCOUNT_NAME_LENGTH)) {
    return invalidRequest("accountName", "Enter an account name from 1 to " + MAX_ACCOUNT_NAME_LENGTH + " characters.");
  }

  try {
    const account = await withLocalAccountDatabase((db, ownerId) =>
      createAccount(db, ownerId, { brokerage, accountName: accountName?.trim() }));
    return json({ ok: true, data: account }, 201);
  } catch {
    return unavailable("Could not save the brokerage account. Try again.");
  }
}
