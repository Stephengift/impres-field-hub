import { connection } from "next/server";
import { z } from "zod";
import { endSession, getSession, sessionConfigured, startSession, verifyPassword } from "@/lib/auth";
import { dbErrorResponse, getDb } from "@/lib/db";
import { ensureDemoAccounts, findUserByEmail, isEmpty, resetDemoData } from "@/lib/db/queries";
import type { SessionUser } from "@/lib/permissions";

/** GET /api/session: who is signed in (401 if nobody). */
export async function GET() {
  await connection(); // per request, never at build time
  const user = await getSession();
  return user ? Response.json({ user }) : Response.json({ error: "unauthenticated" }, { status: 401 });
}

const SignIn = z.object({ email: z.string().trim().email().max(200), password: z.string().min(1).max(200) });

/** POST /api/session: sign in with email and password. */
export async function POST(request: Request) {
  const parsed = SignIn.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid", message: "Enter an email and password." }, { status: 400 });

  if (!sessionConfigured()) {
    return Response.json(
      { error: "not-configured", message: "Sign-in isn't set up: SESSION_SECRET is missing on the server." },
      { status: 503 },
    );
  }
  const db = getDb();
  if (!db) return Response.json({ error: "not-configured", message: "Sign-in needs the database." }, { status: 503 });

  try {
    if (await isEmpty(db)) await resetDemoData(db); // first run: load the demo data and accounts
    else await ensureDemoAccounts(db); // data from before sign-in existed: add the accounts
    const found = await findUserByEmail(db, parsed.data.email);
    // Same message whether the email or the password is wrong, so emails can't be probed.
    if (!found || !verifyPassword(parsed.data.password, found.passwordHash)) {
      return Response.json({ error: "invalid", message: "Wrong email or password." }, { status: 401 });
    }
    const user: SessionUser = { id: found.id, name: found.name, email: found.email, role: found.role };
    await startSession(user);
    return Response.json({ user });
  } catch (error) {
    return dbErrorResponse(error);
  }
}

/** DELETE /api/session: sign out. */
export async function DELETE() {
  await endSession();
  return Response.json({ ok: true });
}
