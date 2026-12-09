import type postgres from "postgres";
import { hashPassword } from "@/lib/auth";
import * as demo from "@/lib/demo-data";
import type { Role, SessionUser } from "@/lib/permissions";
import { CATEGORIES, type ActionItem, type Rep, type Visit } from "@/lib/types";

/**
 * All SQL the app runs. Rows are converted to the same Rep / Visit / ActionItem
 * shapes the pages already use.
 *
 * Every query is scoped to the signed-in user (docs/DESIGN.md section 3):
 *   manager  → their own team, including private notes
 *   director → every team in their region, read-only, no private notes
 *   rep      → only their own visits, once finalised; no private notes
 */

type Db = postgres.Sql;

const DEMO_REGION_ID = "reg-canada";
/** Dates shown to the manager are in their local time (the database stores UTC). */
const TIME_ZONE = "America/Toronto";

export interface AllData {
  reps: Rep[];
  visits: Visit[];
  actionItems: ActionItem[];
}

// ---------- Sign-in ----------

export async function findUserByEmail(db: Db, email: string) {
  const [row] = await db<(SessionUser & { passwordHash: string | null })[]>`
    select id, full_name as name, email, role, password_hash as "passwordHash"
    from users
    where lower(email) = lower(${email})`;
  return row;
}

/**
 * Data created before sign-in existed has no emails or passwords. Give the demo people their
 * testing accounts (and add the director) without touching any visits.
 */
export async function ensureDemoAccounts(db: Db) {
  const [{ missing }] = await db<{ missing: number }[]>`
    select count(*)::int as missing from users where password_hash is null`;
  const [{ director }] = await db<{ director: number }[]>`
    select count(*)::int as director from users where role = 'director'`;
  if (!missing && director) return;

  await db.begin(async (tx) => {
    await tx`insert into regions ${tx({ id: DEMO_REGION_ID, name: "Eastern Canada" })} on conflict (id) do nothing`;
    await tx`
      insert into users ${tx({
        id: demo.DEMO_DIRECTOR.id,
        full_name: demo.DEMO_DIRECTOR.name,
        email: demo.DEMO_DIRECTOR.email,
        role: "director",
        region_id: DEMO_REGION_ID,
        territory: "Eastern Canada",
      })}
      on conflict (id) do nothing`;
    const accounts = [
      { id: demo.DEMO_MANAGER.id, email: demo.DEMO_MANAGER.email },
      { id: demo.DEMO_DIRECTOR.id, email: demo.DEMO_DIRECTOR.email },
      ...demo.reps.map((r) => ({ id: r.id, email: r.email })),
    ];
    for (const a of accounts) {
      await tx`
        update users set email = ${a.email}, password_hash = ${hashPassword(demo.DEMO_PASSWORD)}, region_id = ${DEMO_REGION_ID}
        where id = ${a.id} and password_hash is null`;
    }
  });
}

// ---------- Read ----------

/** Which reps this user may see. */
function repScope(db: Db, user: SessionUser) {
  switch (user.role) {
    case "manager":
      return db`u.manager_id = ${user.id}`;
    case "director":
      return db`u.region_id = (select region_id from users where id = ${user.id})`;
    case "rep":
      return db`u.id = ${user.id}`;
    default:
      return db`false`;
  }
}

/** Which visits this user may see (alias v). */
function visitScope(db: Db, user: SessionUser) {
  switch (user.role) {
    case "manager": // including archived ones, so they can be restored
      return db`v.manager_id = ${user.id}`;
    case "director":
      return db`v.archived_at is null and v.rep_id in (
        select r.id from users r where r.region_id = (select region_id from users where id = ${user.id}))`;
    case "rep": // a visit is shared with the rep once it's finalised
      return db`v.rep_id = ${user.id} and v.finalized_at is not null and v.archived_at is null`;
    default:
      return db`false`;
  }
}

export async function loadForUser(db: Db, user: SessionUser): Promise<AllData> {
  const showNotes = user.role === "manager";

  const reps = await db<Rep[]>`
    select u.id,
           u.full_name                          as name,
           u.division,
           u.territory,
           to_char(u.start_date, 'YYYY-MM-DD')  as "startDate",
           u.avatar_color                       as "avatarColor"
    from users u
    where u.role = 'rep' and ${repScope(db, user)}
    order by u.full_name`;

  // Ratings are rows in the database; rebuild { categoryKey: score } per visit.
  // Archived visits are included (flagged), so they can be shown and restored.
  const visitRows = await db<(Omit<Visit, "archivedAt" | "finalizedAt"> & { archivedAt: string | null; finalizedAt: string | null })[]>`
    select v.id,
           v.rep_id                                 as "repId",
           to_char(v.visit_date, 'YYYY-MM-DD')      as date,
           v.customer_type                          as "customerType",
           v.accounts_visited                       as "accountsVisited",
           v.strengths,
           v.development_areas                      as "developmentAreas",
           case when ${showNotes} then coalesce(n.notes, '') else '' end as notes, -- private: manager only
           to_char(v.next_visit_date, 'YYYY-MM-DD') as "nextVisitDate",
           to_char(v.archived_at at time zone ${TIME_ZONE}, 'YYYY-MM-DD') as "archivedAt",
           to_char(v.finalized_at at time zone ${TIME_ZONE}, 'YYYY-MM-DD') as "finalizedAt",
           coalesce((select json_object_agg(r.category_key, r.score)
                     from ratings r where r.visit_id = v.id), '{}') as ratings
    from visits v
    left join visit_private_notes n on n.visit_id = v.id
    where ${visitScope(db, user)}
    order by v.visit_date, v.id`;

  const items = await db<(Omit<ActionItem, "completedDate"> & { completedDate: string | null })[]>`
    select a.id,
           a.rep_id                                 as "repId",
           a.visit_id                               as "visitId",
           a.text,
           a.status,
           to_char(a.created_date, 'YYYY-MM-DD')    as "createdDate",
           to_char(a.completed_date, 'YYYY-MM-DD')  as "completedDate"
    from action_items a
    join visits v on v.id = a.visit_id
    where ${visitScope(db, user)}
    order by a.created_date, a.id`;

  const visits: Visit[] = visitRows.map(({ archivedAt, finalizedAt, ...v }) => ({
    ...v,
    ...(archivedAt ? { archivedAt } : {}),
    ...(finalizedAt ? { finalizedAt } : {}),
  }));
  const actionItems: ActionItem[] = items.map(({ completedDate, ...a }) =>
    completedDate ? { ...a, completedDate } : a,
  );

  return { reps: [...reps], visits, actionItems };
}

export async function isEmpty(db: Db): Promise<boolean> {
  const [{ count }] = await db<{ count: number }[]>`select count(*)::int as count from users`;
  return count === 0;
}

// ---------- Write ----------

/**
 * Saves a visit, its ratings, private notes and new action items in one transaction.
 * Returns false if the rep isn't on this manager's team.
 */
export async function insertVisit(db: Db, manager: SessionUser, visit: Visit, actionItems: ActionItem[]) {
  return db.begin(async (tx) => {
    const [own] = await tx`
      select 1 from users where id = ${visit.repId} and role = 'rep' and manager_id = ${manager.id}`;
    if (!own) return false;

    await tx`
      insert into visits ${tx({
        id: visit.id,
        rep_id: visit.repId,
        manager_id: manager.id,
        visit_date: visit.date,
        customer_type: visit.customerType,
        accounts_visited: visit.accountsVisited,
        strengths: visit.strengths,
        development_areas: visit.developmentAreas,
        next_visit_date: visit.nextVisitDate,
      })}`;

    await tx`insert into ratings ${tx(ratingRows(visit))}`;

    if (visit.notes) {
      await tx`insert into visit_private_notes ${tx({ visit_id: visit.id, notes: visit.notes })}`;
    }
    if (actionItems.length) {
      await tx`insert into action_items ${tx(actionItems.map(actionItemRow))}`;
    }
    return true;
  });
}

export type EditResult = "ok" | "not-found" | "finalized" | "archived";

/**
 * Updates a visit's details, ratings and private notes (not its rep), in one transaction.
 * Refuses finalised or archived visits; the database trigger refuses finalised ones again.
 */
export async function updateVisit(db: Db, manager: SessionUser, visit: Visit): Promise<EditResult> {
  return db.begin(async (tx): Promise<EditResult> => {
    const [row] = await tx<{ finalized: boolean; archived: boolean }[]>`
      select finalized_at is not null as finalized, archived_at is not null as archived
      from visits
      where id = ${visit.id} and manager_id = ${manager.id}
      for update`;
    if (!row) return "not-found";
    if (row.finalized) return "finalized";
    if (row.archived) return "archived";

    await tx`
      update visits set
        visit_date        = ${visit.date},
        customer_type     = ${visit.customerType},
        accounts_visited  = ${visit.accountsVisited},
        strengths         = ${visit.strengths},
        development_areas = ${visit.developmentAreas},
        next_visit_date   = ${visit.nextVisitDate}
      where id = ${visit.id}`;

    await tx`
      insert into ratings ${tx(ratingRows(visit))}
      on conflict (visit_id, category_key) do update set score = excluded.score`;

    await tx`
      insert into visit_private_notes ${tx({ visit_id: visit.id, notes: visit.notes })}
      on conflict (visit_id) do update set notes = excluded.notes`;

    return "ok";
  });
}

/** Locks a visit for good. Returns the finalised date, or the reason it couldn't be finalised. */
export async function finalizeVisit(db: Db, manager: SessionUser, id: string) {
  const rows = await db<{ finalizedAt: string }[]>`
    update visits
    set finalized_at = now()
    where id = ${id} and manager_id = ${manager.id} and finalized_at is null and archived_at is null
    returning to_char(finalized_at at time zone ${TIME_ZONE}, 'YYYY-MM-DD') as "finalizedAt"`;
  if (rows.length) return { finalizedAt: rows[0].finalizedAt };
  const [row] = await db<{ finalized: boolean }[]>`
    select finalized_at is not null as finalized from visits where id = ${id} and manager_id = ${manager.id}`;
  return row ? (row.finalized ? "finalized" : "archived") : "not-found";
}

/**
 * Ticks an action item open/done. Allowed for the rep's manager, or for the rep themselves
 * on their own items from a visit they can see. Returns false if not found or not allowed.
 */
export async function updateActionItemStatus(db: Db, user: SessionUser, id: string, status: ActionItem["status"]) {
  const rows = await db`
    update action_items a
    set status = ${status},
        completed_date = case when ${status} = 'done' then (now() at time zone ${TIME_ZONE})::date else null end
    from visits v
    where a.id = ${id}
      and v.id = a.visit_id
      and ((${user.role} = 'manager' and v.manager_id = ${user.id})
        or (${user.role} = 'rep' and a.rep_id = ${user.id} and v.finalized_at is not null and v.archived_at is null))
    returning a.id`;
  return rows.length > 0;
}

/** Archive (hide) or restore a visit. Never deletes. Returns the archive date, or null if restored. */
export async function setVisitArchived(db: Db, manager: SessionUser, id: string, archived: boolean) {
  const rows = await db<{ archivedAt: string | null }[]>`
    update visits
    set archived_at = case when ${archived} then now() else null end
    where id = ${id} and manager_id = ${manager.id}
    returning to_char(archived_at at time zone ${TIME_ZONE}, 'YYYY-MM-DD') as "archivedAt"`;
  return rows.length ? { archivedAt: rows[0].archivedAt } : null;
}

/** Empties every table and loads the demo data again, in one transaction. */
export async function resetDemoData(db: Db) {
  await db.begin(async (tx) => {
    await tx`truncate action_items, visit_private_notes, ratings, visits, users, categories, regions`;

    await tx`insert into regions ${tx({ id: DEMO_REGION_ID, name: "Eastern Canada" })}`;

    // Testing accounts: everyone shares demo.DEMO_PASSWORD, stored hashed.
    const person = (id: string, name: string, email: string, role: Role, managerId: string | null) => ({
      id,
      full_name: name,
      email,
      role,
      manager_id: managerId,
      region_id: DEMO_REGION_ID,
      division: null as string | null,
      territory: "Eastern Canada" as string | null,
      start_date: null as string | null,
      avatar_color: null as string | null,
      password_hash: hashPassword(demo.DEMO_PASSWORD),
    });
    const { DEMO_MANAGER: m, DEMO_DIRECTOR: d } = demo;

    // Director first: the manager and reps don't reference them, but order keeps it readable.
    await tx`insert into users ${tx(person(d.id, d.name, d.email, "director", null))}`;
    await tx`insert into users ${tx(person(m.id, m.name, m.email, "manager", null))}`;
    await tx`
      insert into users ${tx(
        demo.reps.map((r) => ({
          ...person(r.id, r.name, r.email, "rep", m.id),
          division: r.division,
          territory: r.territory,
          start_date: r.startDate,
          avatar_color: r.avatarColor,
        })),
      )}`;

    await tx`
      insert into categories ${tx(
        CATEGORIES.map((c, i) => ({
          key: c.key,
          label: c.label,
          hint_3: c.hint3,
          hint_5: c.hint5,
          sort_order: i + 1,
          active: true,
        })),
      )}`;

      //Assigning reps to visits
    await tx`
      insert into visits ${tx(
        demo.visits.map((v) => ({
          id: v.id,
          rep_id: v.repId,
          manager_id: demo.DEMO_MANAGER.id,
          visit_date: v.date,
          customer_type: v.customerType,
          accounts_visited: v.accountsVisited,
          strengths: v.strengths,
          development_areas: v.developmentAreas,
          next_visit_date: v.nextVisitDate,
        })),
      )}`;

    await tx`insert into ratings ${tx(demo.visits.flatMap(ratingRows))}`;

    await tx`
      insert into visit_private_notes ${tx(
        demo.visits.filter((v) => v.notes).map((v) => ({ visit_id: v.id, notes: v.notes })),
      )}`;

    await tx`insert into action_items ${tx(demo.actionItems.map(actionItemRow))}`;

    // Lock the finalised demo visits last: once locked, their ratings can't be inserted.
    const finalized = demo.visits.filter((v) => v.finalizedAt);
    if (finalized.length) {
      await tx`
        update visits as v
        set finalized_at = (d.finalized_on::date + time '12:00') at time zone ${TIME_ZONE}
        from (values ${tx(finalized.map((v) => [v.id, v.finalizedAt!]))}) as d (id, finalized_on)
        where v.id = d.id`;
    }
  });
}

// ---------- Row helpers ----------

function ratingRows(visit: Visit) {
  return CATEGORIES.map((c) => ({
    visit_id: visit.id,
    category_key: c.key,
    score: visit.ratings[c.key],
  }));
}

function actionItemRow(a: ActionItem) {
  return {
    id: a.id,
    rep_id: a.repId,
    visit_id: a.visitId,
    text: a.text,
    status: a.status,
    created_date: a.createdDate,
    completed_date: a.completedDate ?? null,
  };
}
