import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { SessionUser } from "@/lib/permissions";

/**
 * Sign-in for the proof of concept (server only).
 *
 * - Passwords are stored hashed (scrypt with a random salt), never as plain text.
 * - After sign-in the browser holds a session cookie: the user's id, name and role, signed with
 *   SESSION_SECRET. It can't be read by page scripts (httpOnly) or changed without breaking the
 *   signature, so the role in it can be trusted.
 * - Every API route calls authorize() before touching data.
 *
 * Production would use Microsoft Entra ID (SSO) instead; the permission checks stay the same.
 */

const COOKIE = "impres_session";
const MAX_AGE_SECONDS = 60 * 60 * 12; // a working day

/** False when the server is missing SESSION_SECRET in production: nobody can sign in. */
export function sessionConfigured(): boolean {
  try {
    secret();
    return true;
  } catch {
    return false;
  }
}

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (value && value.length >= 32) return value;
  if (process.env.NODE_ENV !== "production") return "development-only-secret-do-not-use-in-production";
  throw new Error("SESSION_SECRET must be set (at least 32 characters)");
}

// ---------- Passwords ----------

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  const [scheme, saltHex, hashHex] = (stored ?? "").split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

// ---------- Session cookie ----------

function sign(data: string): string {
  return createHmac("sha256", secret()).update(data).digest("base64url");
}

function encode(user: SessionUser): string {
  const payload = Buffer.from(
    JSON.stringify({ user, exp: Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS }),
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function decode(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null; // tampered
  try {
    const { user, exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
      user: SessionUser;
      exp: number;
    };
    return exp > Date.now() / 1000 ? user : null; // expired
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionUser | null> {
  if (!sessionConfigured()) return null; // misconfigured server: treat everyone as signed out
  return decode((await cookies()).get(COOKIE)?.value);
}

export async function startSession(user: SessionUser) {
  (await cookies()).set(COOKIE, encode(user), {
    httpOnly: true, // page scripts can't read it
    sameSite: "lax", // not sent on cross-site form posts
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

// ---------- Guard for API routes ----------

/**
 * Returns the signed-in user, or a 401/403 response to send back.
 *   const auth = await authorize((u) => can(u, "createVisit"));
 *   if ("response" in auth) return auth.response;
 */
export async function authorize(
  allowed?: (user: SessionUser) => boolean,
): Promise<{ user: SessionUser } | { response: Response }> {
  const user = await getSession();
  if (!user) {
    return { response: Response.json({ error: "unauthenticated", message: "Please sign in." }, { status: 401 }) };
  }
  if (allowed && !allowed(user)) {
    return {
      response: Response.json(
        { error: "forbidden", message: "Your role isn't allowed to do this." },
        { status: 403 },
      ),
    };
  }
  return { user };
}
