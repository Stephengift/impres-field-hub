"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import * as demo from "./demo-data";
import type { ActionItem, Rep, Visit } from "./types";

/**
 * Data layer for the proof of concept.
 * Everything lives in the browser's localStorage, seeded with demo data on first load.
 * In production this would be replaced by an API + database; screens only use useData(),
 * so they would not need to change.
 */

const STORAGE_KEY = "impres-field-hub:v1";

interface DataState {
  reps: Rep[];
  visits: Visit[];
  actionItems: ActionItem[];
}

interface DataContextValue extends DataState {
  ready: boolean; // false during server render / before the browser data is read
  addVisit: (visit: Visit, newActionItems: ActionItem[]) => void;
  setActionItemStatus: (id: string, status: ActionItem["status"]) => void;
  resetDemoData: () => void;
}

const seed = (): DataState => ({
  reps: demo.reps,
  visits: demo.visits,
  actionItems: demo.actionItems,
});

// ---------- Tiny localStorage-backed store (read via useSyncExternalStore) ----------

const SERVER_SNAPSHOT = seed();
let cache: DataState | null = null;
const listeners = new Set<() => void>();

function read(): DataState {
  if (cache) return cache;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    cache = saved ? (JSON.parse(saved) as DataState) : seed();
  } catch {
    cache = seed(); // corrupt or unavailable storage: fall back to demo data
  }
  return cache;
}

function write(update: (s: DataState) => DataState) {
  cache = update(read());
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // storage full or blocked: keep working in memory
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const noopSubscribe = () => () => {};

// ---------- React provider ----------

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(subscribe, read, () => SERVER_SNAPSHOT);
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);

  const addVisit = useCallback((visit: Visit, newActionItems: ActionItem[]) => {
    write((s) => ({
      ...s,
      visits: [...s.visits, visit],
      actionItems: [...s.actionItems, ...newActionItems],
    }));
  }, []);

  const setActionItemStatus = useCallback((id: string, status: ActionItem["status"]) => {
    const today = new Date().toISOString().slice(0, 10);
    write((s) => ({
      ...s,
      actionItems: s.actionItems.map((a) =>
        a.id === id
          ? { ...a, status, completedDate: status === "done" ? today : undefined }
          : a,
      ),
    }));
  }, []);

  const resetDemoData = useCallback(() => write(() => seed()), []);

  const value = useMemo(
    () => ({ ...state, ready, addVisit, setActionItemStatus, resetDemoData }),
    [state, ready, addVisit, setActionItemStatus, resetDemoData],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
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
