"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { addDays, format, parseISO } from "date-fns";
import { ArrowDownRight, ArrowUpRight, CalendarClock, Check, History, Lock, Plus, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AICoach } from "@/components/ai-coach";
import { RepAvatar } from "@/components/rep-avatar";
import { ScoreBadge, StatusBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";
import { lastVisitFor, repStatus, useData, visitsFor } from "@/lib/store";
import {
  CATEGORIES,
  SCALE,
  overallScore,
  type ActionItem,
  type CustomerType,
  type Ratings,
  type Visit,
} from "@/lib/types";

const CUSTOMER_TYPES: CustomerType[] = ["Physician", "Pharmacist", "Hospital / Procurement", "Clinic"];
const NEXT_VISIT_DAYS = 35; // 5 weeks: middle of the 4–6 week cadence
const iso = (d: Date) => format(d, "yyyy-MM-dd");

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

const RATING_STYLE: Record<number, string> = {
  1: "bg-red-600 text-white border-red-600",
  2: "bg-amber-500 text-white border-amber-500",
  3: "bg-sky-600 text-white border-sky-600",
  4: "bg-emerald-600 text-white border-emerald-600",
  5: "bg-emerald-700 text-white border-emerald-700",
};

/**
 * The field visit form, used for a new visit and for editing one (until it's finalised).
 * Editing changes details, ratings, notes and the next visit date; a visit's action items
 * are ticked off on the visit page, and its rep can't change.
 */
// Outside the component so the React compiler doesn't treat it as render code.
function newVisitId() {
  return `v-${Date.now()}`;
}

export function VisitForm({ editing }: { editing?: Visit }) {
  const { reps, visits, archivedVisits, actionItems, addVisit, updateVisit, setActionItemStatus } = useData();
  const router = useRouter();
  const params = useSearchParams();
  const isEdit = Boolean(editing);

  const [repId, setRepId] = useState(editing?.repId ?? params.get("rep") ?? "");
  const [date, setDate] = useState(editing?.date ?? iso(new Date()));
  const [customerType, setCustomerType] = useState<CustomerType | "">(editing?.customerType ?? "");
  const [accountsVisited, setAccountsVisited] = useState(editing?.accountsVisited ?? "");
  const [ratings, setRatings] = useState<Partial<Ratings>>(editing?.ratings ?? {});
  const [strengths, setStrengths] = useState(editing?.strengths ?? "");
  const [developmentAreas, setDevelopmentAreas] = useState(editing?.developmentAreas ?? "");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [newActions, setNewActions] = useState<string[]>([]);
  const [actionDraft, setActionDraft] = useState("");
  // null = auto (date + 5 weeks)
  const [nextVisitDate, setNextVisitDate] = useState<string | null>(editing?.nextVisitDate ?? null);
  const [reviewed, setReviewed] = useState<Record<string, "done" | "open">>({}); // previous action items ticked off today
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const rep = reps.find((r) => r.id === repId);
  // When editing, "last visit" means the one before this visit.
  const lastVisit = !repId
    ? undefined
    : editing
      ? visitsFor(visits, repId).filter((v) => v.id !== editing.id && v.date < editing.date).at(-1)
      : lastVisitFor(visits, repId);
  // A field visit is one rep, one day (the database enforces this too). Archived visits still count.
  const sameDayVisit =
    repId && date
      ? [...visits, ...archivedVisits].find((v) => v.repId === repId && v.date === date && v.id !== editing?.id)
      : undefined;
  // Reviewing earlier action items is part of recording a new visit, not editing an old one.
  const openItems = useMemo(
    () => (isEdit ? [] : actionItems.filter((a) => a.repId === repId && a.status === "open")),
    [actionItems, repId, isEdit],
  );

  const ratedCount = CATEGORIES.filter((c) => ratings[c.key]).length;
  const allRated = ratedCount === CATEGORIES.length;
  const liveScore = ratedCount
    ? Math.round((CATEGORIES.reduce((s, c) => s + (ratings[c.key] ?? 0), 0) / ratedCount) * 10) / 10
    : null;
  const effectiveNextVisit = nextVisitDate ?? (date ? iso(addDays(parseISO(date), NEXT_VISIT_DAYS)) : "");

  const errors = {
    rep: !repId,
    date: !date,
    customerType: !customerType,
    ratings: !allRated,
  };
  const hasErrors = Object.values(errors).some(Boolean);

  function addAction() {
    const text = actionDraft.trim();
    if (!text) return;
    setNewActions((a) => [...a, text]);
    setActionDraft("");
  }

  function handleRepChange(id: string) {
    setRepId(id);
    setReviewed({});
  }

  async function handleSave() {
    setSubmitted(true);
    if (sameDayVisit) {
      toast.error("Visit not saved", {
        description: `${rep?.name} already has a field visit on this date. Choose another date.`,
      });
      return;
    }
    if (hasErrors) {
      toast.error("Please complete the required fields", {
        description: !allRated ? `${CATEGORIES.length - ratedCount} categories still need a rating.` : undefined,
      });
      return;
    }

    const visitId = editing?.id ?? newVisitId();
    const visit: Visit = {
      id: visitId,
      repId,
      date,
      customerType: customerType as CustomerType,
      accountsVisited: accountsVisited.trim(),
      ratings: ratings as Ratings,
      strengths: strengths.trim(),
      developmentAreas: developmentAreas.trim(),
      notes: notes.trim(),
      nextVisitDate: effectiveNextVisit,
    };
    const items: ActionItem[] = newActions
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text, i) => ({
      id: `a-${visitId}-${i + 1}`,
      repId,
      visitId,
      text,
      status: "open",
      createdDate: date,
    }));

    setSaving(true);
    if (editing) {
      try {
        await updateVisit(visit);
      } catch (error) {
        toast.error("Changes not saved", { description: (error as Error).message });
        setSaving(false);
        return;
      }
      toast.success("Changes saved", { description: `Overall score ${overallScore(visit).toFixed(1)}` });
      router.push(`/visits/${visitId}`);
      return;
    }
    try {
      await addVisit(visit, items);
    } catch (error) {
      // Rejected by the server or database (e.g. a second visit for this rep on the same day)
      toast.error("Visit not saved", { description: (error as Error).message });
      setSaving(false);
      return;
    }
    Object.entries(reviewed).forEach(([id, status]) => setActionItemStatus(id, status));

    toast.success(`Visit with ${rep?.name} saved`, {
      description: `Saved as a draft. Finalise it to share with ${rep?.name.split(" ")[0] ?? "the rep"}. Next visit ${format(parseISO(effectiveNextVisit), "MMM d, yyyy")}`,
    });
    router.push(`/visits/${visitId}`);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{isEdit ? "Edit Field Visit" : "New Field Visit"}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {isEdit
            ? "Correct the details, ratings or notes. Changes are allowed until the visit is finalised."
            : "Record today\u2019s observations, rate each skill and agree coaching actions."}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ---------- Left: the form ---------- */}
        <div className="space-y-6 lg:col-span-2">
          {/* 1. Visit details */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">1. Visit details</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Representative" error={submitted && errors.rep}>
                <select
                  className={selectClass}
                  value={repId}
                  onChange={(e) => handleRepChange(e.target.value)}
                  disabled={isEdit}
                  title={isEdit ? "A visit's representative can't be changed" : undefined}
                  aria-invalid={submitted && errors.rep}
                >
                  <option value="">Select a representative…</option>
                  {reps.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.division}, {r.territory})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Visit date" error={submitted && errors.date}>
                <Input type="date" className="h-9" value={date} max={iso(new Date())} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Customer type" error={submitted && errors.customerType}>
                <select
                  className={selectClass}
                  value={customerType}
                  onChange={(e) => setCustomerType(e.target.value as CustomerType)}
                  aria-invalid={submitted && errors.customerType}
                >
                  <option value="">Select…</option>
                  {CUSTOMER_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Accounts visited">
                <Input
                  className="h-9"
                  placeholder="e.g. Dr. Patel – Riverside Family Health"
                  value={accountsVisited}
                  onChange={(e) => setAccountsVisited(e.target.value)}
                />
              </Field>
              {sameDayVisit && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200 sm:col-span-2"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <p>
                    {rep?.name.split(" ")[0]} already has a field visit on{" "}
                    {format(parseISO(sameDayVisit.date), "MMMM d, yyyy")}
                    {sameDayVisit.archivedAt && " (archived)"}. A field visit covers the whole day, so there is one per
                    day.{" "}
                    <Link href={`/visits/${sameDayVisit.id}`} className="font-medium underline">
                      Open that visit
                    </Link>{" "}
                    or choose another date.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. Ratings */}
          <Card className={cn(submitted && errors.ratings && "ring-2 ring-red-300")}>
            <CardHeader>
              <CardTitle className="text-base">2. Performance ratings</CardTitle>
              <CardDescription>
                1 = Needs significant development · 3 = Meets expectations · 5 = Exemplary
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100">
              {CATEGORIES.map((c) => (
                <RatingRow
                  key={c.key}
                  category={c}
                  value={ratings[c.key]}
                  previous={lastVisit?.ratings[c.key]}
                  missing={submitted && !ratings[c.key]}
                  onChange={(v) => setRatings((r) => ({ ...r, [c.key]: v }))}
                />
              ))}
            </CardContent>
          </Card>

          {/* 3. Coaching notes */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">3. Coaching notes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Field label="Strengths observed">
                <Textarea value={strengths} onChange={(e) => setStrengths(e.target.value)} placeholder="What went well on today's calls?" />
              </Field>
              <Field label="Areas for development">
                <Textarea
                  value={developmentAreas}
                  onChange={(e) => setDevelopmentAreas(e.target.value)}
                  placeholder="What should they focus on before the next visit?"
                />
              </Field>
              <Field
                label={
                  <>
                    <Lock className="size-3.5 text-slate-500" /> Private notes
                    <span className="text-xs font-normal text-slate-500">(manager only, never shown to the rep)</span>
                  </>
                }
              >
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Your own observations, context, customer feedback" />
              </Field>
            </CardContent>
          </Card>

          {/* 4. Action items + follow-up */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">4. Action plan &amp; follow-up</CardTitle>
              <CardDescription>Agreed actions carry over and are reviewed at the next visit.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {isEdit ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
                  Action items agreed at this visit are ticked off on the visit page.
                </p>
              ) : (
                <>
                  <AICoach
                    request={
                      rep
                        ? {
                            repName: rep.name,
                            division: rep.division,
                            customerType: customerType || undefined,
                            ratings,
                            previousRatings: lastVisit?.ratings,
                            strengths,
                            developmentAreas,
                            notes,
                            openActionItems: openItems.filter((a) => reviewed[a.id] !== "done").map((a) => a.text),
                          }
                        : null
                    }
                    ratedCount={ratedCount}
                    addedActions={newActions}
                    onAddAction={(text) => setNewActions((list) => (list.includes(text) ? list : [...list, text]))}
                  />
                  <div className="space-y-2">
                    {newActions.map((a, i) => (
                      <div key={i} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm focus-within:border-brand/50 focus-within:bg-white">
                        <input
                          value={a}
                          onChange={(e) => setNewActions((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
                          aria-label={`Action item ${i + 1}`}
                          className="min-w-0 flex-1 bg-transparent py-0.5 outline-none"
                        />
                        <button
                          onClick={() => setNewActions((list) => list.filter((_, j) => j !== i))}
                          className="text-slate-400 hover:text-red-600"
                          aria-label="Remove action item"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <Input
                        className="h-9"
                        placeholder="e.g. Role-play the top 3 competitor objections"
                        value={actionDraft}
                        onChange={(e) => setActionDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addAction();
                          }
                        }}
                      />
                      <Button variant="outline" className="h-9" onClick={addAction}>
                        <Plus /> Add
                      </Button>
                    </div>
                  </div>
                </>
              )}

              <Field label="Next visit date">
                <div className="flex items-center gap-3">
                  <Input
                    type="date"
                    className="h-9 max-w-48"
                    value={effectiveNextVisit}
                    onChange={(e) => setNextVisitDate(e.target.value)}
                  />
                  <span className="text-xs text-slate-500">
                    {nextVisitDate ? (
                      <button className="text-brand hover:underline" onClick={() => setNextVisitDate(null)}>
                        Reset to 5 weeks
                      </button>
                    ) : (
                      "Auto-set to 5 weeks out (4–6 week cadence)"
                    )}
                  </span>
                </div>
              </Field>
            </CardContent>
          </Card>
        </div>

        {/* ---------- Right: summary + last visit context ---------- */}
        <div className="space-y-6 lg:sticky lg:top-8 lg:self-start">
          <Card>
            <CardContent className="space-y-4">
              {rep ? (
                <div className="flex items-center gap-3">
                  <RepAvatar rep={rep} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink">{rep.name}</p>
                    <p className="text-xs text-slate-500">
                      {rep.division} · {rep.territory}
                    </p>
                  </div>
                  <StatusBadge status={repStatus(lastVisit?.date)} />
                </div>
              ) : (
                <p className="text-sm text-slate-500">Select a representative to begin.</p>
              )}

              <div className="rounded-lg bg-slate-50 p-4 text-center">
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Overall score</p>
                <p className="mt-1 text-4xl font-semibold text-ink tabular-nums">{liveScore?.toFixed(1) ?? "-"}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {ratedCount} of {CATEGORIES.length} categories rated
                </p>
                {liveScore !== null && lastVisit && allRated && (
                  <ScoreChange current={liveScore} previous={overallScore(lastVisit)} />
                )}
              </div>

              <Button className="h-10 w-full bg-brand hover:bg-brand-dark" onClick={handleSave} disabled={saving}>
                <Check /> {saving ? "Saving…" : isEdit ? "Save changes" : "Save visit"}
              </Button>
              <Link href={editing ? `/visits/${editing.id}` : "/"} className="block text-center text-xs text-slate-500 hover:text-slate-700">
                Cancel
              </Link>
            </CardContent>
          </Card>

          {rep && <LastVisitPanel lastVisit={lastVisit} openItems={openItems} reviewed={reviewed} setReviewed={setReviewed} />}
        </div>
      </div>
    </div>
  );
}

// ---------- Pieces ----------

function Field({ label, error, children }: { label: React.ReactNode; error?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className={cn(error && "text-red-600")}>
        {label}
        {error && <span className="text-xs font-normal">· required</span>}
      </Label>
      {children}
    </div>
  );
}

function RatingRow({
  category,
  value,
  previous,
  missing,
  onChange,
}: {
  category: (typeof CATEGORIES)[number];
  value?: number;
  previous?: number;
  missing: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium text-ink", missing && "text-red-600")}>{category.label}</p>
        <p className="mt-0.5 text-xs text-slate-500">
          <span className="font-medium text-slate-600">3:</span> {category.hint3} ·{" "}
          <span className="font-medium text-slate-600">5:</span> {category.hint5}
        </p>
        {value && <p className="mt-1 text-xs font-medium text-slate-700">{SCALE[value]}</p>}
      </div>
      <div className="flex items-center gap-3">
        {previous !== undefined && (
          <span className="text-xs whitespace-nowrap text-slate-400" title="Rating at the previous visit">
            Last: {previous}
          </span>
        )}
        <div className="flex gap-1" role="radiogroup" aria-label={category.label}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              role="radio"
              aria-checked={value === n}
              title={SCALE[n]}
              onClick={() => onChange(n)}
              className={cn(
                "size-9 rounded-lg border text-sm font-semibold transition-colors",
                value === n ? RATING_STYLE[n] : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
              )}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ScoreChange({ current, previous }: { current: number; previous: number }) {
  const delta = Math.round((current - previous) * 10) / 10;
  if (delta === 0) return <p className="mt-2 text-xs text-slate-500">Same as last visit ({previous.toFixed(1)})</p>;
  const up = delta > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <p className={cn("mt-2 inline-flex items-center gap-1 text-xs font-medium", up ? "text-emerald-600" : "text-red-600")}>
      <Icon className="size-3.5" />
      {up ? "+" : ""}
      {delta.toFixed(1)} vs last visit ({previous.toFixed(1)})
    </p>
  );
}

function LastVisitPanel({
  lastVisit,
  openItems,
  reviewed,
  setReviewed,
}: {
  lastVisit?: Visit;
  openItems: ActionItem[];
  reviewed: Record<string, "done" | "open">;
  setReviewed: React.Dispatch<React.SetStateAction<Record<string, "done" | "open">>>;
}) {
  if (!lastVisit) {
    return (
      <Card>
        <CardContent className="text-sm text-slate-500">No previous visits. This will be the first one.</CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="size-4 text-brand" /> Last visit
        </CardTitle>
        <CardDescription className="flex items-center gap-2">
          {format(parseISO(lastVisit.date), "MMM d, yyyy")} · {lastVisit.customerType}
          <ScoreBadge score={overallScore(lastVisit)} className="ml-auto" />
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {lastVisit.developmentAreas && (
          <div>
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Development focus</p>
            <p className="mt-1 text-sm text-slate-700">{lastVisit.developmentAreas}</p>
          </div>
        )}
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-slate-500 uppercase">
            <CalendarClock className="size-3.5" /> Open action items
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Did they follow through? Tick off what&apos;s done.</p>
          {openItems.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No open action items.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {openItems.map((a) => {
                const done = reviewed[a.id] === "done";
                return (
                  <li key={a.id}>
                    <label className="flex cursor-pointer items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-emerald-600"
                        checked={done}
                        onChange={(e) =>
                          setReviewed((r) => {
                            const next = { ...r };
                            if (e.target.checked) next[a.id] = "done";
                            else delete next[a.id];
                            return next;
                          })
                        }
                      />
                      <span className={cn("text-slate-700", done && "text-slate-400 line-through")}>{a.text}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

