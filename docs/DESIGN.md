# IMPRES Field Performance Hub: Design

This document covers the requirements, platform, users and permissions, data model, and how access rules are enforced.
The app in this repository is a **proof of concept**: email-and-password sign-in with three roles (manager, rep, director), data in a PostgreSQL database (Supabase) with browser storage as a fallback. Sections 3–6 describe the **production design** it would grow into. Section 7 compares the two.

---

## 1. Requirements (traced to the brief)

| Brief says | Requirement |
|---|---|
| "a sales manager spends **a day** with **one** of their sales representatives" | **R1.** A visit records one rep, one manager, one date (a whole day, not a single call). |
| "review the representative's **performance**" | **R2.** Rate the rep on defined skills (1–5). |
| "provide **feedback and coaching**" | **R3.** Record strengths, development areas and coaching action items. |
| "understanding of promotional data, proper use of physical study aids, ability to handle customer objections" | **R4.** These three are rating categories, worded as in the brief. |
| "**etc.**" | **R5.** Categories are extensible (added: pre-call planning, opening and engagement, closing, compliance). |
| "for **each member of their team**" | **R6.** A manager has a roster of reps and can view the team as a whole. |
| "commonly **every 4–6 weeks**" | **R7.** Track when each rep is due or overdue for a visit. |
| "**record** and **track** performance ratings" | **R8.** Save visits and show trends across visits. |
| "**look professional**" | **R9.** Polished, consistent design. |
| "**intuitive workflow**" | **R10.** Guided, step-by-step visit form. |
| "**easily reference their activity history**" | **R11.** Searchable, filterable history and a profile per rep. |
| "**be creative**" | **R12.** Coaching loop (last-visit context, carried-over actions), team insights, AI coaching assistant. |
| "**populate it with demonstration data**" | **R13.** Realistic seed data with a reset option. |
| "**share your screen and present**" | **R14.** No dependency that can fail mid-demo. |

---

## 2. Platform: web app

| Option | Decision |
|---|---|
| **Responsive web app** | **Chosen.** One codebase for laptop, tablet and phone. No app-store releases. Managers review on laptops. |

---

## 3. Users and permissions

### Roles

| Role | Description |
|---|---|
| **Sales Manager** | Conducts field visits for their own team. |
| **Sales Rep** | Team member who is visited and coached. |
| **Regional Director** | Oversees several managers. Read-only. |
| **Admin** | IT or operations. Sets things up (accounts, team assignments, rating categories). Does not coach and does not see ratings. |

### Permission matrix

✅ allowed · ❌ not allowed

| What they want to do | Manager | Rep | Director | Admin |
|---|---|---|---|---|
| **Create a field visit** | ✅ own team only | ❌ no self-grading | ❌ | ❌ |
| **Edit a visit** | ✅ until finalised | ❌ | ❌ | ❌ |
| **Permanently delete a visit** | ❌ archive only | ❌ | ❌ | ❌ |
| **See visits and ratings** | ✅ own team | ✅ own, once shared | ✅ own region | ❌ |
| **See the manager's private notes** | ✅ | ❌ | ❌ | ❌ |
| **See another rep's scores** | ✅ own team | ❌ | ✅ own region | ❌ |
| **Create a coaching task** | ✅ | ❌ | ❌ | ❌ |
| **Tick a coaching task as done** | ✅ | ✅ own, status only | ❌ | ❌ |
| **See team insights / heatmap** | ✅ own team | ❌ | ✅ own region | ❌ |
| **See names, emails, who manages whom** | ✅ own team | ❌ | ✅ own region | ✅ all |
| **Add people, move reps, switch off logins, add categories** | ❌ | ❌ | ❌ | ✅ |

Two principles shape this table:

- **Separation of duties.** Managers do not control who is on their team. Otherwise a manager could move a struggling rep off their team to improve their numbers, or add someone else's rep to read their scores. Team membership is changed only by an admin.
- **Least privilege.** Each role gets only what its job needs. An admin sets up accounts, so an admin can see the people list but never ratings, notes or insights.

### What must NOT be possible

- A rep cannot create visits or change ratings (no self-grading).
- A rep cannot see other reps' scores (privacy).
- A rep cannot see the manager's private notes.
- A manager cannot see another manager's team.
- A manager cannot change who is on their team (separation of duties).
- Nobody can permanently delete a visit, and finalised visits cannot change (audit trail for a regulated industry).
- A director can read but not modify.
- An admin can manage accounts and teams but cannot read visits, ratings or notes (least privilege).

---

## 4. Storage: SQL (PostgreSQL)

| Criterion | SQL (Postgres) | NoSQL (e.g. Firestore) |
|---|---|---|
| Data shape | Naturally relational: manager → reps → visits → ratings / actions | Requires duplication or multiple lookups |
| Analytics (team averages, heatmap, trends) | One `GROUP BY` query | Weak aggregation; computed in app code |
| Integrity (score 1–5, a visit must have a real rep) | `CHECK` constraints and foreign keys | App code only |
| Permissions in the database | Row-level security (RLS) | Security rules |

**Decision:** PostgreSQL (for example on Supabase, which bundles authentication and row-level security).

---

## 5. Data model

### Entity-relationship diagram

```mermaid
erDiagram
    REGIONS ||--o{ USERS : "contains"
    USERS ||--o{ USERS : "manages (rep.manager_id)"
    USERS ||--o{ VISITS : "is visited (rep_id)"
    USERS ||--o{ VISITS : "conducts (manager_id)"
    VISITS ||--|{ RATINGS : "has one per category"
    CATEGORIES ||--o{ RATINGS : "rates"
    VISITS ||--o| VISIT_PRIVATE_NOTES : "has"
    VISITS ||--o{ ACTION_ITEMS : "agrees"
    USERS ||--o{ ACTION_ITEMS : "owns (rep_id)"
    USERS ||--o{ AUDIT_LOG : "performs"

    REGIONS {
        uuid id PK
        text name
    }
    USERS {
        uuid id PK
        text full_name
        text email UK
        text role "manager | rep | director | admin"
        uuid manager_id FK "set for reps"
        uuid region_id FK
        text division "Pharma | Medical Devices"
        text territory
    }
    CATEGORIES {
        text key PK
        text label
        text hint_3
        text hint_5
        int sort_order
        bool active
    }
    VISITS {
        uuid id PK
        uuid rep_id FK
        uuid manager_id FK
        date visit_date
        text customer_type
        text accounts_visited
        text strengths
        text development_areas
        date next_visit_date
        timestamptz shared_at "visible to rep after this"
        timestamptz finalized_at "locked after this"
        timestamptz archived_at "soft delete"
    }
    RATINGS {
        uuid visit_id PK, FK
        text category_key PK, FK
        smallint score "1 to 5"
    }
    VISIT_PRIVATE_NOTES {
        uuid visit_id PK, FK
        text notes
    }
    ACTION_ITEMS {
        uuid id PK
        uuid rep_id FK
        uuid visit_id FK "where it was agreed"
        text text
        text status "open | done"
        timestamptz completed_at
    }
    AUDIT_LOG {
        bigint id PK
        uuid user_id FK
        text table_name
        uuid record_id
        text action
        timestamptz changed_at
        jsonb diff
    }
```

### Key design decisions

1. **Derived values are calculated, not stored.** The overall score is the average of a visit's ratings. A rep's status (on track / due soon / overdue) is today minus their last visit date. Storing them would risk them going stale.
2. **Ratings are rows, not columns.** Adding a category (R5) needs no schema change, and "team average for Closing" is a single query.
3. **Categories are data.** Different clients or divisions can have different skills without a code release.
4. **Action items link to both the visit and the rep.** The visit records where an item was agreed. The rep link lets open items follow the rep to the next visit (the coaching loop).
5. **Private notes are in their own table**, so they can have stricter access than the rest of the visit.
6. **One visit per rep per day** (`UNIQUE (rep_id, visit_date)`), matching the brief's definition of a field visit.

### Schema (PostgreSQL)

```sql
CREATE TABLE regions (
  id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL
);

CREATE TABLE users (
  id          uuid PRIMARY KEY,                 -- equals the auth user id
  full_name   text NOT NULL,
  email       text UNIQUE NOT NULL,
  role        text NOT NULL CHECK (role IN ('manager','rep','director','admin')),
  manager_id  uuid REFERENCES users(id),        -- set for reps
  region_id   uuid REFERENCES regions(id),
  division    text CHECK (division IN ('Pharma','Medical Devices')),
  territory   text
);

CREATE TABLE categories (
  key         text PRIMARY KEY,                 -- e.g. 'objection_handling'
  label       text NOT NULL,
  hint_3      text,
  hint_5      text,
  sort_order  int,
  active      boolean NOT NULL DEFAULT true
);

CREATE TABLE visits (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rep_id            uuid NOT NULL REFERENCES users(id),
  manager_id        uuid NOT NULL REFERENCES users(id),
  visit_date        date NOT NULL,
  customer_type     text NOT NULL,
  accounts_visited  text,
  strengths         text,
  development_areas text,
  next_visit_date   date,
  shared_at         timestamptz,
  finalized_at      timestamptz,
  archived_at       timestamptz,
  UNIQUE (rep_id, visit_date)
);

CREATE TABLE ratings (
  visit_id      uuid NOT NULL REFERENCES visits(id),
  category_key  text NOT NULL REFERENCES categories(key),
  score         smallint NOT NULL CHECK (score BETWEEN 1 AND 5),
  PRIMARY KEY (visit_id, category_key)
);

CREATE TABLE visit_private_notes (
  visit_id  uuid PRIMARY KEY REFERENCES visits(id),
  notes     text
);

CREATE TABLE action_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rep_id        uuid NOT NULL REFERENCES users(id),
  visit_id      uuid NOT NULL REFERENCES visits(id),
  text          text NOT NULL,
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done')),
  completed_at  timestamptz
);

CREATE TABLE audit_log (
  id          bigserial PRIMARY KEY,
  user_id     uuid REFERENCES users(id),
  table_name  text NOT NULL,
  record_id   uuid,
  action      text NOT NULL,
  changed_at  timestamptz NOT NULL DEFAULT now(),
  diff        jsonb
);
```

---

## 6. Enforcing the rules

Hiding a button is not security. Each rule is enforced in several layers, and the database is the last line of defence.

| Layer | Role | Example |
|---|---|---|
| 1. UI | Convenience only: hide what the user can't do | Reps never see "New Field Visit" |
| 2. Authentication | Proves identity; the token carries the user id and role | Supabase Auth or Microsoft SSO |
| 3. API / server | Checks role and ownership before every action | `POST /visits` returns 403 unless the caller manages that rep |
| 4. Row-level security | The database itself refuses unauthorised rows, even if the API has a bug | Policies below |
| 5. Constraints and triggers | Keep data valid and locked | Score 1–5; no updates after `finalized_at`; every change logged |

### Row-level security policies

```sql
ALTER TABLE visits ENABLE ROW LEVEL SECURITY;

-- Managers: full access to visits of their own reps
CREATE POLICY manager_own_team ON visits FOR ALL
  USING      (manager_id = auth.uid())
  WITH CHECK (manager_id = auth.uid()
              AND rep_id IN (SELECT id FROM users WHERE manager_id = auth.uid()));

-- Reps: read their own visits, only once shared
CREATE POLICY rep_read_own ON visits FOR SELECT
  USING (rep_id = auth.uid() AND shared_at IS NOT NULL AND archived_at IS NULL);

-- Directors: read-only access to their region
CREATE POLICY director_read_region ON visits FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM users r, users d
    WHERE r.id = visits.rep_id AND d.id = auth.uid()
      AND d.role = 'director' AND d.region_id = r.region_id));

-- Private notes: the visit's manager only (no other policy, so no other access)
ALTER TABLE visit_private_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY manager_only ON visit_private_notes FOR ALL
  USING (EXISTS (SELECT 1 FROM visits v
                 WHERE v.id = visit_id AND v.manager_id = auth.uid()));

-- Action items: reps may update only the status columns of their own items
ALTER TABLE action_items ENABLE ROW LEVEL SECURITY;
REVOKE UPDATE ON action_items FROM authenticated;
GRANT  UPDATE (status, completed_at) ON action_items TO authenticated;
CREATE POLICY rep_complete_own ON action_items FOR UPDATE
  USING (rep_id = auth.uid());
-- Managers receive a separate full-access policy for their team's items.

-- No hard deletes for anyone: archive instead
REVOKE DELETE ON visits, ratings, action_items FROM authenticated;

-- Users: only admins can add people or change team membership (separation of duties)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_manage_users ON users FOR ALL
  USING      (EXISTS (SELECT 1 FROM users me WHERE me.id = auth.uid() AND me.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM users me WHERE me.id = auth.uid() AND me.role = 'admin'));
-- Admins get no policy on visits, ratings, notes or action items,
-- so the database returns nothing to them there (least privilege).
```

### Lock and audit trigger (outline)

```sql
CREATE FUNCTION protect_finalized_visit() RETURNS trigger AS $$
BEGIN
  IF OLD.finalized_at IS NOT NULL THEN
    RAISE EXCEPTION 'Visit % is finalised and cannot be changed', OLD.id;
  END IF;
  INSERT INTO audit_log (user_id, table_name, record_id, action, diff)
  VALUES (auth.uid(), 'visits', OLD.id, 'update',
          jsonb_build_object('before', to_jsonb(OLD), 'after', to_jsonb(NEW)));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER visits_protect BEFORE UPDATE ON visits
  FOR EACH ROW EXECUTE FUNCTION protect_finalized_visit();
```

---

## 7. Proof of concept vs production

| | Proof of concept (this repo) | Production design |
|---|---|---|
| Platform | Next.js web app | Same, then PWA |
| Users | Sign-in with email and password (testing accounts share one password, stored hashed). Roles: manager, rep, director | Four roles with Microsoft SSO |
| Storage | PostgreSQL on Supabase (`supabase/schema.sql`); falls back to browser storage if the database is unreachable | PostgreSQL with RLS policies per role |
| Data model | The tables in section 5 without `audit_log`; text IDs so the demo data stays readable | Same tables, UUIDs, plus `audit_log` |
| Data access | API routes on the server (`src/app/api/`). A signed, httpOnly session cookie identifies the user; every route checks it | Same, with the identity from SSO |
| Permissions | Layers 1–3 of section 6: screens hide what a role can't do; the server refuses it (403) and filters every query by role in SQL, so a rep never receives other reps' data or private notes (`src/lib/permissions.ts`, `src/lib/db/queries.ts`). RLS is on with no policies, so Supabase's public API can read nothing | Adds layer 4: the per-role RLS policies in section 6, so the database filters rows itself |
| Rules enforced | Server validation (zod), plus database `CHECK`, foreign keys and one visit per rep per day | Same, plus the finalised-visit lock |
| Record keeping | Archive and restore (sets `archived_at`; nothing is deleted). Edit until finalised, then locked by the `protect_finalized_*` triggers in `supabase/schema.sql`. Private notes kept in their own table and labelled "manager only" | Same |
| Audit | None | `audit_log` table recording every change |

### How the proof of concept's data flows

```
Browser (pages use useData())
   │  fetch /api/data, /api/visits, /api/action-items/:id, /api/reset
   ▼
Next.js API routes (server)  ── validate input (zod)
   │  SQL via postgres.js, DATABASE_URL from environment
   ▼
PostgreSQL (Supabase)  ── CHECK, foreign keys, UNIQUE (rep_id, visit_date)
```

If the database is unreachable, the app keeps working from browser storage and the sidebar shows "Saved in this browser".
