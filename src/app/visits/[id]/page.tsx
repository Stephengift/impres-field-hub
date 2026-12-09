"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import {
  Archive,
  ArchiveRestore,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  ClipboardList,
  Lock,
  Minus,
  Pencil,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RepAvatar } from "@/components/rep-avatar";
import { ScoreBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";
import { canCompleteActionItem } from "@/lib/permissions";
import { useData, visitsFor } from "@/lib/store";
import { CATEGORIES, SCALE, overallScore } from "@/lib/types";

const BAR_COLOR: Record<number, string> = {
  1: "bg-red-500",
  2: "bg-amber-500",
  3: "bg-sky-500",
  4: "bg-emerald-500",
  5: "bg-emerald-600",
};

export default function VisitDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const {
    reps,
    visits,
    archivedVisits,
    actionItems,
    archivedActionItems,
    setActionItemStatus,
    setVisitArchived,
    finalizeVisit,
    me,
    can,
  } = useData();
  const canEdit = can("editVisit");

  const visit = visits.find((v) => v.id === id) ?? archivedVisits.find((v) => v.id === id);
  if (!visit) {
    return (
      <div className="py-20 text-center">
        <h1 className="text-xl font-semibold text-ink">Visit not found</h1>
        <p className="mt-2 text-sm text-slate-500">It may have been removed when the demo data was reset.</p>
        <Link href="/visits" className={cn(buttonVariants({ variant: "outline" }), "mt-6")}>
          Back to visit history
        </Link>
      </div>
    );
  }

  const archived = Boolean(visit.archivedAt);
  const rep = reps.find((r) => r.id === visit.repId);
  // An archived visit is shown in place among the rep's visits, but doesn't count anywhere else.
  const repVisits = visitsFor(archived ? [...visits, visit] : visits, visit.repId);
  const index = repVisits.findIndex((v) => v.id === visit.id);
  const prev = index > 0 ? repVisits[index - 1] : undefined;
  const next = index < repVisits.length - 1 ? repVisits[index + 1] : undefined;
  const score = overallScore(visit);
  const items = (archived ? archivedActionItems : actionItems).filter((a) => a.visitId === visit.id);

  function handleArchive() {
    if (!visit) return;
    const message =
      "Archive this visit?\n\nIt will be hidden from the dashboard, charts and history. It is not deleted: you can restore it from Visit History.";
    if (!window.confirm(message)) return;
    const visitId = visit.id;
    setVisitArchived(visitId, true);
    toast.success("Visit archived", {
      description: "Hidden everywhere, but not deleted.",
      action: { label: "Undo", onClick: () => setVisitArchived(visitId, false) },
    });
    router.push("/visits");
  }

  function handleFinalize() {
    if (!visit) return;
    const message = `Finalise this visit?\n\nRatings and notes will be locked permanently. Do this once you've reviewed the visit with ${rep?.name ?? "the rep"}.`;
    if (!window.confirm(message)) return;
    finalizeVisit(visit.id);
    toast.success("Visit finalised", { description: "Ratings and notes are now locked." });
  }

  function handleRestore() {
    if (!visit) return;
    setVisitArchived(visit.id, false);
    toast.success("Visit restored");
  }

  return (
    <div className="space-y-6">
      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Link href="/visits" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-ink">
          <ArrowLeft className="size-4" /> Visit history
        </Link>
        <div className="flex gap-2">
          {!archived && canEdit && (
            <Button variant="ghost" size="sm" className="text-slate-500" onClick={handleArchive}>
              <Archive /> Archive visit
            </Button>
          )}
          {prev && (
            <Link href={`/visits/${prev.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <ArrowLeft /> Previous visit
            </Link>
          )}
          {next && (
            <Link href={`/visits/${next.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Next visit <ArrowRight />
            </Link>
          )}
        </div>
      </div>

      {archived && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 px-5 py-3.5 text-sm text-amber-900 ring-1 ring-amber-200">
          <Archive className="size-4 shrink-0 text-amber-600" />
          <p className="flex-1">
            <span className="font-medium">Archived on {format(parseISO(visit.archivedAt!), "MMMM d, yyyy")}.</span> Hidden
            from the dashboard, charts and history, but never deleted: the record is kept for audit.
          </p>
          {canEdit && (
            <Button variant="outline" size="sm" onClick={handleRestore}>
              <ArchiveRestore /> Restore visit
            </Button>
          )}
        </div>
      )}

      {/* Header */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-5">
          {rep && <RepAvatar rep={rep} size="lg" />}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
              Field visit {index + 1} of {repVisits.length}
            </p>
            <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-ink">
              {rep ? (
                <Link href={`/reps/${rep.id}`} className="hover:underline">
                  {rep.name}
                </Link>
              ) : (
                "Unknown rep"
              )}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {format(parseISO(visit.date), "EEEE, MMMM d, yyyy")} · {visit.customerType}
              {visit.accountsVisited && <> · {visit.accountsVisited}</>}
            </p>
            {rep && (
              <p className="mt-0.5 text-xs text-slate-400">
                {rep.division} · {rep.territory}
              </p>
            )}
          </div>
          <div className="text-center">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Overall</p>
            <ScoreBadge score={score} className="mt-1 px-3 py-1 text-2xl" />
            {prev && <Change value={score - overallScore(prev)} />}
          </div>

          {/* Lock status: editable until finalised, then locked for good */}
          <div className="flex basis-full flex-wrap items-center gap-3 border-t border-slate-200/70 pt-4">
            {visit.finalizedAt ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                  <Lock className="size-3.5" /> Finalised {format(parseISO(visit.finalizedAt), "MMM d, yyyy")}
                </span>
                <p className="text-xs text-slate-500">Locked: ratings and notes can no longer change.</p>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                  <Pencil className="size-3.5" /> Draft
                </span>
                <p className="flex-1 text-xs text-slate-500">
                  {canEdit
                    ? `Draft: ${rep?.name.split(" ")[0] ?? "The rep"} can't see this visit until you finalise it.`
                    : "Not yet finalised by the manager."}
                </p>
                {!archived && canEdit && (
                  <div className="flex gap-2">
                    <Link href={`/visits/${visit.id}/edit`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      <Pencil /> Edit
                    </Link>
                    <Button size="sm" className="bg-brand hover:bg-brand-dark" onClick={handleFinalize}>
                      <Lock /> Finalise
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Ratings */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Performance ratings</CardTitle>
            <CardDescription>{prev ? "Grey marker shows the rating at the previous visit" : "First recorded visit"}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {CATEGORIES.map((c) => {
              const value = visit.ratings[c.key];
              const before = prev?.ratings[c.key];
              return (
                <div key={c.key}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-medium text-ink">{c.label}</p>
                    <p className="text-xs text-slate-500">
                      <span className="font-semibold text-ink">{value}</span> · {SCALE[value]}
                      {before !== undefined && before !== value && (
                        <span className={cn("ml-2 font-medium", value > before ? "text-emerald-600" : "text-red-600")}>
                          {value > before ? "▲" : "▼"} from {before}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="relative mt-1.5 h-2.5 rounded-full bg-slate-100">
                    <div className={cn("h-full rounded-full", BAR_COLOR[value])} style={{ width: `${(value / 5) * 100}%` }} />
                    {before !== undefined && (
                      <div
                        className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 rounded bg-slate-400"
                        style={{ left: `calc(${(before / 5) * 100}% - 1px)` }}
                        title={`Previous visit: ${before}`}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Right column */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardList className="size-4 text-brand" /> Action items
              </CardTitle>
              <CardDescription>Agreed at this visit</CardDescription>
            </CardHeader>
            <CardContent>
              {items.length === 0 ? (
                <p className="text-sm text-slate-500">No action items recorded.</p>
              ) : (
                <ul className="space-y-2">
                  {items.map((a) => (
                    <li key={a.id}>
                      <label className="flex cursor-pointer items-start gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4 accent-emerald-600"
                          checked={a.status === "done"}
                          disabled={archived || !canCompleteActionItem(me, a.repId)}
                          onChange={(e) => setActionItemStatus(a.id, e.target.checked ? "done" : "open")}
                        />
                        <span className={cn("text-slate-700", a.status === "done" && "text-slate-400 line-through")}>
                          {a.text}
                          {a.completedDate && (
                            <span className="block text-xs text-slate-400 no-underline">
                              Done {format(parseISO(a.completedDate), "MMM d")}
                            </span>
                          )}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center gap-3">
              <span className="rounded-md bg-brand-50 p-2 text-brand">
                <CalendarClock className="size-4" />
              </span>
              <div className="flex-1">
                <p className="text-xs text-slate-500">Next visit scheduled</p>
                <p className="text-sm font-medium text-ink">{format(parseISO(visit.nextVisitDate), "EEEE, MMMM d, yyyy")}</p>
              </div>
            </CardContent>
          </Card>

          {rep && !next && !archived && can("createVisit") && (
            <Link
              href={`/visits/new?rep=${rep.id}`}
              className={cn(buttonVariants({ size: "lg" }), "w-full bg-brand hover:bg-brand-dark")}
            >
              <Plus /> Start next visit with {rep.name.split(" ")[0]}
            </Link>
          )}
        </div>
      </div>

      {/* Coaching notes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Coaching notes</CardTitle>
        </CardHeader>
        <CardContent className={cn("grid gap-6", can("viewPrivateNotes") ? "md:grid-cols-3" : "md:grid-cols-2")}>
          <Note title="Strengths observed" text={visit.strengths} tone="emerald" />
          <Note title="Areas for development" text={visit.developmentAreas} tone="amber" />
          {/* Private notes: manager only. Other roles never receive them from the server. */}
          {can("viewPrivateNotes") && <Note
            title={
              <span className="inline-flex items-center gap-1">
                <Lock className="size-3" /> Private notes · manager only
              </span>
            }
            text={visit.notes}
            tone="slate"
          />}
        </CardContent>
      </Card>
    </div>
  );
}

function Note({ title, text, tone }: { title: React.ReactNode; text: string; tone: "emerald" | "amber" | "slate" }) {
  const border = { emerald: "border-emerald-400", amber: "border-amber-400", slate: "border-slate-300" }[tone];
  return (
    <div className={cn("border-l-2 pl-4", border)}>
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{title}</p>
      <p className="mt-1.5 text-sm whitespace-pre-line text-slate-700">{text || <span className="text-slate-400">-</span>}</p>
    </div>
  );
}

function Change({ value }: { value: number }) {
  const v = Math.round(value * 10) / 10;
  const Icon = v > 0 ? ArrowUpRight : v < 0 ? ArrowDownRight : Minus;
  return (
    <p
      className={cn(
        "mt-1 inline-flex items-center gap-0.5 text-xs font-medium",
        v > 0 ? "text-emerald-600" : v < 0 ? "text-red-600" : "text-slate-400",
      )}
    >
      <Icon className="size-3.5" />
      {v > 0 ? "+" : ""}
      {v.toFixed(1)} vs previous
    </p>
  );
}
