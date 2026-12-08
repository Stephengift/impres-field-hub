import { authorize } from "@/lib/auth";
import { dbErrorResponse, getDb } from "@/lib/db";
import { updateActionItemStatus } from "@/lib/db/queries";
import { ActionItemStatusBody } from "@/lib/db/validation";

/**
 * PATCH /api/action-items/:id: mark an action item open or done.
 * Managers for their team; reps for their own items only (checked in the SQL); directors never.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize((u) => u.role === "manager" || u.role === "rep");
  if ("response" in auth) return auth.response;

  const db = getDb();
  if (!db) return Response.json({ error: "not-configured" }, { status: 503 });

  const { id } = await params;
  const parsed = ActionItemStatusBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });

  try {
    const found = await updateActionItemStatus(db, auth.user, id, parsed.data.status);
    return found ? Response.json({ ok: true }) : Response.json({ error: "not-found" }, { status: 404 });
  } catch (error) {
    return dbErrorResponse(error);
  }
}
