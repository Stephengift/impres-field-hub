import postgres from "postgres";

/**
 * PostgreSQL connection (server only: imported by API routes, never by pages).
 * DATABASE_URL comes from .env.local locally and from Vercel's settings when deployed.
 * Without it, getDb() returns null and the app keeps using browser storage.
 */

type Db = postgres.Sql;

// Reuse one pool across hot reloads in development
const globalForDb = globalThis as unknown as { impresDb?: Db | null };

export function getDb(): Db | null {
  if (globalForDb.impresDb !== undefined) return globalForDb.impresDb;

  const url = process.env.DATABASE_URL;
  globalForDb.impresDb = url
    ? postgres(url, {
        prepare: false, // required by Supabase's connection pooler (transaction mode)
        ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require",
        max: 5,
        idle_timeout: 20,
        connect_timeout: 10,
      })
    : null;
  return globalForDb.impresDb;
}

/** Turns a database error into a safe HTTP response (no internals leak to the browser). */
export function dbErrorResponse(error: unknown): Response {
  const code = (error as { code?: string })?.code;
  if (code === "42P01" || code === "42703") {
    // undefined_table / undefined_column: the schema is missing or out of date
    return Response.json(
      { error: "schema-missing", message: "Run the latest supabase/schema.sql in the Supabase SQL editor." },
      { status: 503 },
    );
  }
  if (code === "FV001") {
    // raised by the protect_finalized_* triggers in supabase/schema.sql
    return Response.json(
      { error: "finalized", message: "This visit is finalised and can't be changed." },
      { status: 409 },
    );
  }
  if (code === "23505") {
    // unique_violation: the only unique rule users can hit is one visit per rep per day
    return Response.json(
      { error: "duplicate", message: "This rep already has a field visit on that date." },
      { status: 409 },
    );
  }
  if (code === "23503" || code === "23514") {
    // foreign key / check violation
    return Response.json({ error: "invalid", message: "The database rejected this data." }, { status: 400 });
  }
  console.error("[db]", error);
  return Response.json({ error: "unavailable", message: "Database unavailable." }, { status: 503 });
}
