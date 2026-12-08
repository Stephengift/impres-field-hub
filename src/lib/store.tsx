"use client";

import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { toast } from "sonner";
import * as demo from "./demo-data";
import { can, type Action, type SessionUser } from "./permissions";
import type { ActionItem, Rep, Visit } from "./types";

/**
 * Data layer. Pages only use useData(), so they don't know where the data lives.
 *
 * - Database mode: reads and writes go to the PostgreSQL database through /api routes.
 * - Browser mode (safety net): if the database isn't configured or can't be reached,
 *   the app keeps working from localStorage, seeded with demo data.
 * Every change is also mirrored to localStorage, so the safety net has the latest data.
 *
 * Sign-in: the server decides who you are (signed cookie) and what data you receive.
 * The filtering below only mirrors those rules on screen, and covers browser mode.
 */

const STORAGE_KEY = "impres-field-hub:v1";
const LOAD_TIMEOUT_MS = 10_000;

interface DataState {
  reps: Rep[];
  visits: Visit[];
  actionItems: ActionItem[];
}

export type DataSource = "database" | "browser";

interface StoreState extends DataState {
  source: DataSource;
  /** Why we're in browser mode (shown in the sidebar tooltip). */
  sourceReason?: string;
  loaded: boolean; // true once the session check and data load have finished
  /** The signed-in user; null when signed out. */
  me: SessionUser | null;
}

interface DataContextValue extends DataState {
  /** `visits` and `actionItems` above exclude archived visits; these hold the archived ones. */
  archivedVisits: Visit[];
  archivedActionItems: ActionItem[];
  ready: boolean; // false during server render and while the first load is in progress
  me: SessionUser | null;
  /** Whether the signed-in user may do this (the server checks again). */
  can: (action: Action) => boolean;
  /** Throws an Error with a user-facing message if the email or password is wrong. */
  signIn: (email: string, password: string) => Promise<SessionUser>;
  signOut: () => Promise<void>;
  source: DataSource;
  sourceReason?: string;
  /** Throws an Error with a user-facing message if the database rejects the visit. */
  addVisit: (visit: Visit, newActionItems: ActionItem[]) => Promise<void>;
  setActionItemStatus: (id: string, status: ActionItem["status"]) => void;
  /** Saves changes to a visit. Throws an Error with a user-facing message if it's finalised or rejected. */
  updateVisit: (visit: Visit) => Promise<void>;
  /** Locks a visit for good. */
  finalizeVisit: (id: string) => void;
  /** Archive (hide) or restore a visit. Visits are never deleted. */
  setVisitArchived: (id: string, archived: boolean) => void;
  resetDemoData: () => Promise<void>;
}

const seed = (): DataState => ({
  reps: demo.reps,
  visits: demo.visits,
  actionItems: demo.actionItems,
});

const REASONS: Record<string, string> = {
  "not-configured": "No database configured (DATABASE_URL is not set).",
  "schema-missing": "Database tables missing: run supabase/schema.sql.",
  unavailable: "Database unavailable.",
  unreachable: "Couldn't reach the server.",
};

// ---------- Browser storage ----------

function readLocal(): DataState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? (JSON.parse(saved) as DataState) : seed();
  } catch {
    return seed(); // corrupt or unavailable storage: fall back to demo data
  }
}

function saveLocal({ reps, visits, actionItems }: DataState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ reps, visits, actionItems }));
  } catch {
    // storage full or blocked: keep working in memory
  }
}

// ---------- Store (read via useSyncExternalStore) ----------

const SERVER_SNAPSHOT: StoreState = { ...seed(), source: "browser", loaded: false, me: null };
let cache: StoreState | null = null;
let loadStarted = false;
const listeners = new Set<() => void>();

function read(): StoreState {
  if (!cache) cache = { ...readLocal(), source: "browser", loaded: false, me: null };
  return cache;
}

function set(update: (s: StoreState) => StoreState) {
  cache = update(read());
  // Only the manager's full data is mirrored, so a rep's or director's view never overwrites it.
  if (cache.me?.role === "manager") saveLocal(cache);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!loadStarted) {
    loadStarted = true;
    void load();
    // The sign-in cookie is shared by all tabs: when you come back to this tab,
    // check you're still the same person (you may have signed in as someone else elsewhere).
    window.addEventListener("focus", onReturnToTab);
    document.addEventListener("visibilitychange", onReturnToTab);
  }
  return () => listeners.delete(listener);
}

const noopSubscribe = () => () => {};

/** fetch that returns null instead of throwing on network errors and timeouts. */
async function request(url: string, init?: RequestInit): Promise<Response | null> {
  try {
    return await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(LOAD_TIMEOUT_MS),
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    return null;
  }
}

async function reasonFrom(res: Response | null): Promise<string> {
  if (!res) return REASONS.unreachable;
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  return REASONS[body.error ?? ""] ?? body.message ?? REASONS.unavailable;
}

/** Checks who is signed in, then loads the data they may see. */
async function load() {
  const session = await request("/api/session");
  if (!session?.ok) {
    set((s) => ({ ...s, me: null, loaded: true }));
    return;
  }
  const { user } = (await session.json()) as { user: SessionUser };
  set((s) => ({ ...s, me: user }));

  const res = await request("/api/data");
  if (res?.ok) {
    const data = (await res.json()) as DataState;
    set((s) => ({ ...s, ...data, source: "database", loaded: true }));
  } else {
    const sourceReason = await reasonFrom(res);
    set((s) => ({ ...s, source: "browser", sourceReason, loaded: true }));
  }
}

function onReturnToTab() {
  if (document.visibilityState === "visible" && read().loaded) void recheckSession();
}

let recheckInFlight: Promise<boolean> | null = null;

/**
 * Asks the server who is signed in now. If it's someone else (changed in another tab) or
 * nobody, updates the screen and says so. Returns true if the user changed.
 */
function recheckSession(): Promise<boolean> {
  recheckInFlight ??= (async () => {
    const before = read().me;
    const res = await request("/api/session");
    if (!res) return false; // server unreachable: leave things as they are
    const user = res.ok ? ((await res.json()) as { user: SessionUser }).user : null;
    if (user?.id === before?.id) return false;

    toast.info(user ? `You're now signed in as ${user.name}` : "You've been signed out", {
      description: "This changed in another tab, so this page has been updated.",
    });
    if (!user) {
      set((s) => ({ ...s, me: null })); // the app shell sends you to sign in
    } else {
      set((s) => ({ ...s, me: user, loaded: false }));
      await load();
    }
    return true;
  })().finally(() => {
    recheckInFlight = null;
  });
  return recheckInFlight;
}

/** For a refused save: if the signed-in user changed, explain that instead of the raw refusal. */
async function refusalMessage(res: Response): Promise<string> {
  const reason = await reasonFrom(res);
  if ((res.status === 401 || res.status === 403) && (await recheckSession())) {
    return "You're signed in as someone else now (changed in another tab). Nothing was saved.";
  }
  return reason;
}

/** Switch to browser mode after a failed write, and tell the user. */
function fallBack(reason: string) {
  set((s) => ({ ...s, source: "browser", sourceReason: reason }));
  toast.warning("Database unavailable", {
    description: "Your changes are saved in this browser instead.",
  });
}

/**
 * After a background save: if the server refused the change, show why and reload the real data
 * (undoing the optimistic update); if it couldn't be reached, switch to browser storage.
 */
async function afterWrite(res: Response | null) {
  if (res?.ok) return;
  if (res && res.status < 500) {
    const description = await refusalMessage(res);
    toast.error("Change not saved", { description });
    await load(); // undo the optimistic update
    return;
  }
  fallBack(await reasonFrom(res));
}

// ---------- Actions ----------

async function addVisit(visit: Visit, newActionItems: ActionItem[]) {
  if (read().source === "database") {
    const res = await request("/api/visits", {
      method: "POST",
      body: JSON.stringify({ visit, actionItems: newActionItems }),
    });
    if (res && res.status >= 400 && res.status < 500) {
      // The server or database rejected the data itself: don't save it anywhere.
      throw new Error(await refusalMessage(res));
    }
    if (!res?.ok) fallBack(await reasonFrom(res));
  }
  set((s) => ({
    ...s,
    visits: [...s.visits, visit],
    actionItems: [...s.actionItems, ...newActionItems],
  }));
}

function setActionItemStatus(id: string, status: ActionItem["status"]) {
  const today = format(new Date(), "yyyy-MM-dd"); // local date, not UTC
  // Update the screen straight away, then save.
  set((s) => ({
    ...s,
    actionItems: s.actionItems.map((a) =>
      a.id === id ? { ...a, status, completedDate: status === "done" ? today : undefined } : a,
    ),
  }));
  if (read().source === "database") {
    void request(`/api/action-items/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }).then(afterWrite);
  }
}

async function updateVisit(visit: Visit) {
  const current = read().visits.find((v) => v.id === visit.id);
  if (!current) throw new Error("Visit not found.");
  if (current.finalizedAt) throw new Error("This visit is finalised and can't be changed.");
  if (current.archivedAt) throw new Error("Restore this visit before changing it.");

  if (read().source === "database") {
    const res = await request(`/api/visits/${encodeURIComponent(visit.id)}`, {
      method: "PUT",
      body: JSON.stringify({ visit }),
    });
    if (res && res.status >= 400 && res.status < 500) throw new Error(await refusalMessage(res));
    if (!res?.ok) fallBack(await reasonFrom(res));
  }
  // Keep the rep and the archive/finalise state; replace everything the form edits.
  set((s) => ({
    ...s,
    visits: s.visits.map((v) => (v.id === visit.id ? { ...visit, repId: v.repId, archivedAt: v.archivedAt, finalizedAt: v.finalizedAt } : v)),
  }));
}

function finalizeVisit(id: string) {
  set((s) => ({
    ...s,
    visits: s.visits.map((v) => (v.id === id && !v.finalizedAt ? { ...v, finalizedAt: format(new Date(), "yyyy-MM-dd") } : v)),
  }));
  if (read().source === "database") {
    void request(`/api/visits/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ finalized: true }),
    }).then(afterWrite);
  }
}

function setVisitArchived(id: string, archived: boolean) {
  const today = format(new Date(), "yyyy-MM-dd"); // local date, not UTC
  set((s) => ({
    ...s,
    visits: s.visits.map((v) => (v.id === id ? { ...v, archivedAt: archived ? today : undefined } : v)),
  }));
  if (read().source === "database") {
    void request(`/api/visits/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ archived }),
    }).then(afterWrite);
  }
}

async function resetDemoData() {
  // Always try the database, so a reset also reconnects after an outage.
  const res = await request("/api/reset", { method: "POST" });
  if (res?.ok) {
    const data = (await res.json()) as DataState;
    set((s) => ({ ...s, ...data, source: "database", sourceReason: undefined, loaded: true }));
  } else {
    const sourceReason = await reasonFrom(res);
    if (res?.status === 401 || res?.status === 403) throw new Error(sourceReason);
    set((s) => ({ ...s, ...seed(), source: "browser", sourceReason, loaded: true }));
  }
}

async function signIn(email: string, password: string): Promise<SessionUser> {
  const res = await request("/api/session", { method: "POST", body: JSON.stringify({ email, password }) });
  if (!res?.ok) {
    const body = (await res?.json().catch(() => ({}))) as { message?: string } | undefined;
    throw new Error(body?.message ?? REASONS.unreachable);
  }
  const { user } = (await res.json()) as { user: SessionUser };
  set((s) => ({ ...s, me: user, loaded: false }));
  await load();
  return user;
}

async function signOut() {
  await request("/api/session", { method: "DELETE" });
  // Drop whatever the last user could see; the next sign-in loads fresh data.
  set(() => ({ ...readLocal(), source: "browser", loaded: true, me: null }));
}

// ---------- React provider ----------

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(subscribe, read, () => SERVER_SNAPSHOT);
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);

  const value = useMemo<DataContextValue>(() => {
    const { me } = state;
    const { reps, visits: allVisits } = visibleTo(me, state);
    const visibleIds = new Set(allVisits.map((v) => v.id));
    const actionItemsAll = state.actionItems.filter((a) => visibleIds.has(a.visitId));
    // Archived visits (and their action items) are hidden from every screen except history/detail.
    const archivedIds = new Set(allVisits.filter((v) => v.archivedAt).map((v) => v.id));
    return {
      reps,
      visits: allVisits.filter((v) => !archivedIds.has(v.id)),
      actionItems: actionItemsAll.filter((a) => !archivedIds.has(a.visitId)),
      archivedVisits: allVisits.filter((v) => archivedIds.has(v.id)),
      archivedActionItems: actionItemsAll.filter((a) => archivedIds.has(a.visitId)),
      me,
      can: (action: Action) => can(me, action),
      signIn,
      signOut,
      source: state.source,
      sourceReason: state.sourceReason,
      ready: hydrated && state.loaded,
      addVisit,
      setActionItemStatus,
      updateVisit,
      finalizeVisit,
      setVisitArchived,
      resetDemoData,
    };
  }, [state, hydrated]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

/**
 * What each role sees (same rules as the server's SQL in src/lib/db/queries.ts).
 * With the database, the server has already filtered; this matters in browser mode.
 */
function visibleTo(me: SessionUser | null, { reps, visits }: DataState): Pick<DataState, "reps" | "visits"> {
  if (!me) return { reps: [], visits: [] };
  const hideNotes = (v: Visit) => ({ ...v, notes: "" });
  switch (me.role) {
    case "manager":
      return { reps, visits };
    case "director":
      return { reps, visits: visits.filter((v) => !v.archivedAt).map(hideNotes) };
    case "rep":
      return {
        reps: reps.filter((r) => r.id === me.id),
        visits: visits.filter((v) => v.repId === me.id && v.finalizedAt && !v.archivedAt).map(hideNotes),
      };
    default:
      return { reps: [], visits: [] };
  }
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside <DataProvider>");
  return ctx;
}

// ---------- Helpers ----------

export type VisitStatus = "on-track" | "due-soon" | "overdue" | "never-visited";

export const STATUS_LABEL: Record<VisitStatus, string> = {
  "on-track": "On track",
  "due-soon": "Due soon",
  overdue: "Overdue",
  "never-visited": "No visits yet",
};

/** 4–6 week cadence: under 4 weeks on track, 4–6 weeks due soon, over 6 weeks overdue. */
export function repStatus(lastVisitDate: string | undefined, today = new Date()): VisitStatus {
  if (!lastVisitDate) return "never-visited";
  const days = daysSince(lastVisitDate, today);
  if (days < 28) return "on-track";
  if (days <= 42) return "due-soon";
  return "overdue";
}

export function daysSince(date: string, today = new Date()): number {
  return differenceInCalendarDays(today, parseISO(date));
}

/** A rep's visits, oldest first. */
export function visitsFor(visits: Visit[], repId: string): Visit[] {
  return visits.filter((v) => v.repId === repId).sort((a, b) => a.date.localeCompare(b.date));
}

export function lastVisitFor(visits: Visit[], repId: string): Visit | undefined {
  const list = visitsFor(visits, repId);
  return list[list.length - 1];
}
