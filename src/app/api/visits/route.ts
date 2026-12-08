import { authorize } from "@/lib/auth";
import { dbErrorResponse, getDb } from "@/lib/db";
import { insertVisit } from "@/lib/db/queries";
import { NewVisitBody } from "@/lib/db/validation";
import { can } from "@/lib/permissions";
import type { ActionItem, Visit } from "@/lib/types";

/** POST /api/visits: save a new field visit with its ratings, notes and action items. */
export async function POST(request: Request) {
  const auth = await authorize((u) => can(u, "createVisit"));
  if ("response" in auth) return auth.response;

  const db = getDb();
  if (!db) return Response.json({ error: "not-configured" }, { status: 503 });

  const parsed = NewVisitBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "invalid", message: parsed.error.issues[0]?.message }, { status: 400 });
  }

  try {
    const saved = await insertVisit(db, auth.user, parsed.data.visit as Visit, parsed.data.actionItems as ActionItem[]);
    if (!saved) {
      return Response.json({ error: "forbidden", message: "This rep isn't on your team." }, { status: 403 });
    }
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    return dbErrorResponse(error);
  }
}
