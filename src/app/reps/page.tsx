"use client";

import { useMemo } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ArrowDownRight, ArrowUpRight, ClipboardList, Minus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { RepAvatar } from "@/components/rep-avatar";
import { Sparkline } from "@/components/sparkline";
import { ScoreBadge, StatusBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";
import { NotAllowed } from "@/components/not-allowed";
import { daysSince, repStatus, useData, visitsFor, type VisitStatus } from "@/lib/store";
import { overallScore } from "@/lib/types";

const STATUS_ORDER: Record<VisitStatus, number> = { overdue: 0, "never-visited": 1, "due-soon": 2, "on-track": 3 };

export default function RepsPage() {
  const { can } = useData();
  return can("viewTeam") ? <Reps /> : <NotAllowed what="view the team" />;
}

function Reps() {
  const { reps, visits, actionItems } = useData();

  const cards = useMemo(
    () =>
      reps
        .map((rep) => {
          const list = visitsFor(visits, rep.id);
          const scores = list.map(overallScore);
          const last = list[list.length - 1];
          return {
            rep,
            scores,
            last,
            status: repStatus(last?.date),
            openActions: actionItems.filter((a) => a.repId === rep.id && a.status === "open").length,
          };
        })
        .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.rep.name.localeCompare(b.rep.name)),
    [reps, visits, actionItems],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Representatives</h1>
        <p className="mt-1 text-sm text-slate-500">
          {reps.length} reps · {reps.filter((r) => r.division === "Pharma").length} Pharma ·{" "}
          {reps.filter((r) => r.division === "Medical Devices").length} Medical Devices
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ rep, scores, last, status, openActions }) => {
          const latest = scores[scores.length - 1];
          const change = scores.length >= 2 ? Math.round((latest - scores[0]) * 10) / 10 : undefined;
          return (
            <Link key={rep.id} href={`/reps/${rep.id}`} className="group">
              <Card className="h-full transition-shadow group-hover:shadow-md group-hover:ring-brand/30">
                <CardContent className="space-y-4">
                  <div className="flex items-start gap-3">
                    <RepAvatar rep={rep} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink group-hover:text-brand-dark">{rep.name}</p>
                      <p className="text-xs text-slate-500">
                        {rep.division} · {rep.territory}
                      </p>
                    </div>
                    <StatusBadge status={status} />
                  </div>

                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">Latest score</p>
                      <div className="mt-1 flex items-center gap-2">
                        {latest !== undefined ? <ScoreBadge score={latest} /> : <span className="text-slate-400">-</span>}
                        {change !== undefined && <Change value={change} />}
                      </div>
                    </div>
                    <Sparkline values={scores} />
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>
                      {last ? (
                        <>
                          Last visit {format(parseISO(last.date), "MMM d")} ({daysSince(last.date)}d ago)
                        </>
                      ) : (
                        "No visits yet"
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ClipboardList className="size-3.5" /> {openActions} open
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function Change({ value }: { value: number }) {
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium",
        value > 0 ? "text-emerald-600" : value < 0 ? "text-red-600" : "text-slate-400",
      )}
      title="Change since first recorded visit"
    >
      <Icon className="size-3.5" />
      {value > 0 ? "+" : ""}
      {value.toFixed(1)} since first visit
    </span>
  );
}
