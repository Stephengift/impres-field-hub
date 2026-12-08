import { authorize } from "@/lib/auth";
import { dbErrorResponse, getDb } from "@/lib/db";
import { finalizeVisit, setVisitArchived, updateVisit } from "@/lib/db/queries";
import { VisitInput, VisitPatchBody } from "@/lib/db/validation";
import { can } from "@/lib/permissions";
import type { Visit } from "@/lib/types";

type Context = { params: Promise<{ id: string }> };

const REFUSED = {
  "not-found": { status: 404, body: { error: "not-found", message: "Visit not found." } },
  finalized: { status: 409, body: { error: "finalized", message: "This visit is finalised and can't be changed." } },
  archived: { status: 409, body: { error: "archived", message: "Restore this visit before changing it." } },
} as const;

/** PUT /api/visits/:id: edit a visit's details, ratings and notes (until it's finalised). */
export async function PUT(request: Request, { params }: Context) {
  const auth = await authorize((u) => can(u, "editVisit"));
  if ("response" in auth) return auth.response;

  const db = getDb();
  if (!db) return Response.json({ error: "not-configured" }, { status: 503 });

  const { id } = await params;
  const parsed = VisitInput.safeParse((await request.json().catch(() => null))?.visit);
  if (!parsed.success || parsed.data.id !== id) {
    return Response.json({ error: "invalid", message: parsed.error?.issues[0]?.message }, { status: 400 });
  }

  try {
    const result = await updateVisit(db, auth.user, parsed.data as Visit);
    if (result === "ok") return Response.json({ ok: true });
    return Response.json(REFUSED[result].body, { status: REFUSED[result].status });
  } catch (error) {
    return dbErrorResponse(error);
  }
}

/** PATCH /api/visits/:id: archive or restore a visit (never deleted), or finalise it (locked for good). */
export async function PATCH(request: Request, { params }: Context) {
  const auth = await authorize((u) => can(u, "editVisit"));
  if ("response" in auth) return auth.response;

  const db = getDb();
  if (!db) return Response.json({ error: "not-configured" }, { status: 503 });

  const { id } = await params;
  const parsed = VisitPatchBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });

  try {
    if ("finalized" in parsed.data) {
      const result = await finalizeVisit(db, auth.user, id);
      if (typeof result === "object") return Response.json(result);
      return Response.json(REFUSED[result].body, { status: REFUSED[result].status });
    }
    const result = await setVisitArchived(db, auth.user, id, parsed.data.archived);
    return result ? Response.json(result) : Response.json(REFUSED["not-found"].body, { status: 404 });
  } catch (error) {
    return dbErrorResponse(error);
  }
}
