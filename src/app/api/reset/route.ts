import { authorize } from "@/lib/auth";
import { dbErrorResponse, getDb } from "@/lib/db";
import { loadForUser, resetDemoData } from "@/lib/db/queries";
import { can } from "@/lib/permissions";

/**
 * POST /api/reset: empty the database and load the demo data again (managers only).
 * Demo-only: production would have no such endpoint (and no deletes at all).
 */
export async function POST() {
  const auth = await authorize((u) => can(u, "resetDemoData"));
  if ("response" in auth) return auth.response;

  const db = getDb();
  if (!db) return Response.json({ error: "not-configured" }, { status: 503 });

  try {
    await resetDemoData(db);
    return Response.json(await loadForUser(db, auth.user));
  } catch (error) {
    return dbErrorResponse(error);
  }
}
