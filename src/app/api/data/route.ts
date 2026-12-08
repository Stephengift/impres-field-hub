import { connection } from "next/server";
import { authorize } from "@/lib/auth";
import { dbErrorResponse, getDb } from "@/lib/db";
import { isEmpty, loadForUser, resetDemoData } from "@/lib/db/queries";

/**
 * GET /api/data: the reps, visits and action items the signed-in user may see.
 * The filtering happens in SQL, so a rep's browser never receives other reps' data or private notes.
 */
export async function GET() {
  await connection(); // read the database on every request, never at build time

  const auth = await authorize();
  if ("response" in auth) return auth.response;

  const db = getDb();
  if (!db) return Response.json({ error: "not-configured" }, { status: 503 });

  try {
    if (await isEmpty(db)) await resetDemoData(db);
    return Response.json(await loadForUser(db, auth.user));
  } catch (error) {
    return dbErrorResponse(error);
  }
}
