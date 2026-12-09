# IMPRES Field Performance Hub: Design

This document describes the app as built: requirements, platform, users and permissions, storage, data model, how the rules are enforced, and how data flows.
The app is a **proof of concept**: email-and-password sign-in with three roles (manager, rep, director), and data in a PostgreSQL database (Supabase) with browser storage as a fallback.

---

## 1. Requirements (traced to the brief)

| Brief says | Requirement |
|---|---|
| "a sales manager spends **a day** with **one** of their sales representatives" | **R1.** A visit records one rep, one manager, one date (a whole day, not a single call). |
| "review the representative's **performance**" | **R2.** Rate the rep on defined skills (1–5). |
| "provide **feedback and coaching**" | **R3.** Record strengths, development areas and coaching action items. |
| "understanding of promotional data, proper use of physical study aids, ability to handle customer objections" | **R4.** These three are rating categories, worded as in the brief. |
| "**etc.**" | **R5.** Four more categories: pre-call planning, opening and engagement, closing, compliance. |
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

A **responsive web app** (Next.js, TypeScript end to end): one codebase for laptop, tablet and phone, no app-store releases. Managers review on laptops.

---

## 3. Users and permissions

### Roles

| Role | Description |
|---|---|
| **Sales Manager** | Conducts field visits for their own team. |
| **Sales Rep** | Team member who is visited and coached. |
| **Regional Director** | Oversees the managers in their region. Read-only. |

### Permission matrix

✅ allowed · ❌ not allowed

| What they want to do | Manager | Rep | Director |
|---|---|---|---|
| **Create a field visit** | ✅ own team only | ❌ no self-grading | ❌ |
| **Edit a visit** | ✅ until finalised | ❌ | ❌ |
| **Finalise, archive or restore a visit** | ✅ own visits | ❌ | ❌ |
| **Permanently delete a visit** | ❌ archive only | ❌ | ❌ |
| **See visits and ratings** | ✅ own team | ✅ own, once finalised | ✅ own region |
| **See the manager's private notes** | ✅ | ❌ | ❌ |
| **See another rep's scores** | ✅ own team | ❌ | ✅ own region |
| **Create a coaching task** | ✅ | ❌ | ❌ |
| **Tick a coaching task as done** | ✅ | ✅ own, status only | ❌ |
| **See team insights / heatmap** | ✅ own team | ❌ | ✅ own region |

The rules live in one file, `src/lib/permissions.ts`, used by both the screens and the server.

Two principles shape this table:

- **Separation of duties.** Managers do not control who is on their team: no screen or API changes `manager_id`. Otherwise a manager could move a struggling rep off their team to improve their numbers, or add someone else's rep to read their scores.
- **Least privilege.** Each role gets only what its job needs: a rep sees only their own finalised visits, and only managers see private notes.

### What must NOT be possible

- A rep cannot create visits or change ratings (no self-grading).
- A rep cannot see other reps' scores (privacy).
- A rep cannot see the manager's private notes.
- A manager cannot see another manager's team.
- A manager cannot change who is on their team (separation of duties).
- Nobody can permanently delete a visit, and finalised visits cannot change (audit trail for a regulated industry).
- A director can read but not modify.

---

## 4. Storage: SQL (PostgreSQL)

| Criterion | SQL (Postgres) | NoSQL (e.g. Firestore) |
|---|---|---|
| Data shape | Naturally relational: manager → reps → visits → ratings / actions | Requires duplication or multiple lookups |
| Analytics (team averages, heatmap, trends) | `GROUP BY` when needed | Weak aggregation; computed in app code |
| Integrity (score 1–5, a visit must have a real rep) | `CHECK` constraints and foreign keys | App code only |
| Locking finalised records | Triggers inside the database | App code or security rules |

**Decision:** PostgreSQL, hosted on Supabase. The full schema is in `supabase/schema.sql`.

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

    REGIONS {
        text id PK
        text name
    }
    USERS {
        text id PK
        text full_name
        text email UK
        text role "manager | rep | director"
        text manager_id FK "set for reps"
        text region_id FK
        text division "Pharma | Medical Devices"
        text territory
        date start_date
        text avatar_color
        text password_hash "scrypt, never the password"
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
        text id PK
        text rep_id FK
        text manager_id FK
        date visit_date
        text customer_type
        text accounts_visited
        text strengths
        text development_areas
        date next_visit_date
        timestamptz created_at
        timestamptz finalized_at "locked, and visible to the rep, after this"
        timestamptz archived_at "hidden, never deleted"
    }
    RATINGS {
        text visit_id PK, FK
        text category_key PK, FK
        smallint score "1 to 5"
    }
    VISIT_PRIVATE_NOTES {
        text visit_id PK, FK
        text notes
    }
    ACTION_ITEMS {
        text id PK
        text rep_id FK
        text visit_id FK "where it was agreed"
        text text
        text status "open | done"
        date created_date
        date completed_date "set if and only if done"
    }
```

### Key design decisions

1. **Derived values are calculated, not stored.** The overall score is the average of a visit's ratings (`overallScore` in `src/lib/types.ts`). A rep's status is calculated from their last visit date: under 4 weeks on track, 4–6 weeks due soon, over 6 weeks overdue. Storing them would risk them going stale.
2. **Ratings are rows, not columns.** Adding a category needs no schema change, and "team average for Closing" is a single query.
3. **Action items link to both the visit and the rep.** The visit records where an item was agreed. The rep link lets open items follow the rep to the next visit (the coaching loop).
4. **Private notes are in their own table**, so they can be withheld from reps and directors without touching the rest of the visit.
5. **One visit per rep per day** (`UNIQUE (rep_id, visit_date)`), matching the brief's definition of a field visit.
6. **Text IDs** (`rep-sarah`, `mgr-alex`) keep the demo data readable.

---

## 6. Enforcing the rules

Hiding a button is not security. Each rule is enforced in several layers, and the database is the last line of defence.

| Layer | What it does | Where |
|---|---|---|
| 1. Screens | Hide what the user can't do: reps never see "New Field Visit" | `src/lib/permissions.ts`, pages |
| 2. Sign-in | Email and password (scrypt hash with a random salt). A signed, httpOnly session cookie carries the user's id and role | `src/lib/auth.ts`, `/api/session` |
| 3. Server | Every API route checks the cookie (401), the role (403) and the input with zod (400) before touching the database | `src/app/api/`, `src/lib/db/validation.ts` |
| 4. Queries | Every query is filtered by role in SQL, so a rep's browser never receives other reps' data or private notes | `loadForUser` in `src/lib/db/queries.ts` |
| 5. Database | `CHECK` constraints, foreign keys, one visit per rep per day, and triggers that lock finalised visits | `supabase/schema.sql` |

Row-level security is switched on for every table with no policies, so Supabase's public API can read or change nothing. Only the app's server can reach the data.

### Finalised-visit lock

Once `finalized_at` is set, triggers refuse any change to the visit, its ratings or its private notes, and the visit can't be un-finalised, even by a query that bypasses the app. Error code `FV001` lets the app show "This visit is finalised and can't be changed." Archiving a finalised visit is still allowed, because it hides the record without changing it.

```sql
create or replace function protect_finalized_visit() returns trigger
language plpgsql as $$
begin
  if old.finalized_at is not null and
     (new.rep_id, new.visit_date, new.strengths, /* …every recorded column… */ new.finalized_at)
     is distinct from
     (old.rep_id, old.visit_date, old.strengths, /* … */ old.finalized_at)
  then
    raise exception 'Visit % is finalised and cannot be changed', old.id using errcode = 'FV001';
  end if;
  return new;
end;
$$;
```

---

## 7. How data flows

```
Browser (pages use useData() from src/lib/store.tsx)
   │  fetch /api/session, /api/data, /api/visits, /api/visits/:id,
   │        /api/action-items/:id, /api/coach, /api/reset
   ▼
Next.js API routes (server)  ── session cookie, role check, zod validation
   │  SQL via postgres.js, DATABASE_URL from environment
   ▼
PostgreSQL (Supabase)  ── CHECK, foreign keys, UNIQUE (rep_id, visit_date), finalise-lock triggers
```

- Saves update the screen at once and are undone if the server refuses them.
- If the database is unreachable, the app keeps working from browser storage and the sidebar shows "Saved in this browser".
- The AI coach (`/api/coach`) runs on the server, so the API key never reaches the browser. The manager approves every suggestion, and if the AI is unavailable it falls back to rule-based suggestions.
