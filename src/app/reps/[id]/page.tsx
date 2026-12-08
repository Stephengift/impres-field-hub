"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ArrowLeft, CalendarClock, ChevronRight, ClipboardList, History, Plus, TrendingDown, TrendingUp } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RepAvatar } from "@/components/rep-avatar";
import { ScoreBadge, StatusBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";
import { canCompleteActionItem, homeFor } from "@/lib/permissions";
import { daysSince, repStatus, useData, visitsFor } from "@/lib/store";
import { CATEGORIES, SCALE, overallScore, type CategoryKey } from "@/lib/types";

// Validated chart palette (dataviz reference palette, slots 1 & 2)
const SERIES_1 = "#257de0"; // current / only series
const SERIES_2 = "#f47230"; // comparison (first visit)
const AXIS = "#94a3b8";
const GRID = "#e2e8f0";

const SHORT_LABEL: Record<CategoryKey, string> = {
  promotionalData: "Promo data",
  studyAids: "Study aids",
  objectionHandling: "Objections",
  preCallPlanning: "Planning",
  openingEngagement: "Opening",
  closing: "Closing",
  compliance: "Compliance",
};

type Metric = "overall" | CategoryKey;

export default function RepProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { reps, visits, actionItems, setActionItemStatus, me, can } = useData();
  const [metric, setMetric] = useState<Metric>("overall");

  const rep = reps.find((r) => r.id === id);
  if (!rep) {
    return (
      <div className="py-20 text-center">
        <h1 className="text-xl font-semibold text-ink">Representative not found</h1>
        <p className="mt-2 text-sm text-slate-500">Or they aren&apos;t someone your role can see.</p>
        <Link href={me ? homeFor(me) : "/reps"} className={cn(buttonVariants({ variant: "outline" }), "mt-6")}>
          Go to my home page
        </Link>
      </div>
    );
  }

  const list = visitsFor(visits, rep.id);
  const first = list[0];
  const last = list[list.length - 1];
  const status = repStatus(last?.date);
  const repActions = actionItems.filter((a) => a.repId === rep.id);
  const openActions = repActions.filter((a) => a.status === "open");
  const doneCount = repActions.length - openActions.length;
  const completion = repActions.length ? Math.round((doneCount / repActions.length) * 100) : 0;

  const trendData = list.map((v) => ({
    id: v.id,
    label: format(parseISO(v.date), "MMM d"),
    value: metric === "overall" ? overallScore(v) : v.ratings[metric],
  }));
  const metricLabel = metric === "overall" ? "Overall score" : CATEGORIES.find((c) => c.key === metric)!.label;

  const breakdown = CATEGORIES.map((c) => ({
    key: c.key,
    label: c.label,
    short: SHORT_LABEL[c.key],
    first: first?.ratings[c.key] ?? 0,
    latest: last?.ratings[c.key] ?? 0,
  }));
  const ranked = [...breakdown].sort((a, b) => b.latest - a.latest || b.latest - b.first - (a.latest - a.first));
  const strongest = ranked.slice(0, 2);
  const weakest = ranked.slice(-2).reverse();

  return (
    <div className="space-y-6">
      {can("viewTeam") && (
        <Link href="/reps" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-ink">
          <ArrowLeft className="size-4" /> Representatives
        </Link>
      )}

      {/* Header */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-5">
          <RepAvatar rep={rep} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-ink">{rep.name}</h1>
              <StatusBadge status={status} />
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {rep.division} · {rep.territory} · With IMPRES since {format(parseISO(rep.startDate), "MMMM yyyy")}
            </p>
            {last && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500">
                <CalendarClock className="size-3.5" />
                Last visit {format(parseISO(last.date), "MMM d")} ({daysSince(last.date)} days ago) ·{" "}
                {daysSince(last.nextVisitDate) > 0 ? (
                  <span className="font-medium text-red-600">next visit was due {format(parseISO(last.nextVisitDate), "MMM d, yyyy")}</span>
                ) : (
                  <>next visit planned {format(parseISO(last.nextVisitDate), "MMM d, yyyy")}</>
                )}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <Link href={`/visits?rep=${rep.id}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              <History /> All visits
            </Link>
            {can("createVisit") && (
              <Link href={`/visits/new?rep=${rep.id}`} className={cn(buttonVariants({ size: "lg" }), "bg-brand hover:bg-brand-dark")}>
                <Plus /> Start visit
              </Link>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Stat tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Latest score" value={last ? overallScore(last).toFixed(1) : "-"} sub={last ? SCALE[Math.round(overallScore(last))] : ""} />
        <Stat
          label="Change since first visit"
          value={first && last && list.length > 1 ? signed(overallScore(last) - overallScore(first)) : "-"}
          sub={first ? `from ${overallScore(first).toFixed(1)} in ${format(parseISO(first.date), "MMMM")}` : ""}
        />
        <Stat label="Visits recorded" value={String(list.length)} sub="every 4–6 weeks" />
        <Stat label="Action plan follow-through" value={`${completion}%`} sub={`${doneCount} of ${repActions.length} actions completed`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Trend */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Performance trend</CardTitle>
                <CardDescription>{metricLabel} by visit · dashed line = meets expectations (3)</CardDescription>
              </div>
              <select
                className="h-8 rounded-lg border border-input bg-white px-2 text-sm"
                value={metric}
                onChange={(e) => setMetric(e.target.value as Metric)}
                aria-label="Metric to chart"
              >
                <option value="overall">Overall score</option>
                {CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 10, right: 16, bottom: 0, left: -20 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: AXIS, fontSize: 12 }} axisLine={{ stroke: GRID }} tickLine={false} />
                  <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fill: AXIS, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <ReferenceLine y={3} stroke={AXIS} strokeDasharray="4 4" />
                  <Tooltip
                    cursor={{ stroke: AXIS, strokeDasharray: "3 3" }}
                    content={({ active, payload, label }) =>
                      active && payload?.length ? (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                          <p className="font-medium text-ink">{label}</p>
                          <p className="mt-0.5 text-slate-600">
                            {metricLabel}: <span className="font-semibold text-ink">{Number(payload[0].value).toFixed(1)}</span>
                          </p>
                        </div>
                      ) : null
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke={SERIES_1}
                    strokeWidth={2}
                    dot={{ r: 4, fill: SERIES_1, stroke: "#fff", strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: SERIES_1, stroke: "#fff", strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Radar */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Skill profile</CardTitle>
            <CardDescription>Latest visit compared with first recorded visit</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={breakdown} outerRadius="72%" margin={{ top: 0, right: 10, bottom: 0, left: 10 }}>
                  <PolarGrid stroke={GRID} />
                  <PolarAngleAxis dataKey="short" tick={{ fill: "#475569", fontSize: 11 }} />
                  <PolarRadiusAxis domain={[0, 5]} tickCount={6} tick={false} axisLine={false} />
                  {list.length > 1 && (
                    <Radar
                      name={`First visit (${format(parseISO(first.date), "MMM")})`}
                      dataKey="first"
                      stroke={SERIES_2}
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      fill={SERIES_2}
                      fillOpacity={0.08}
                      isAnimationActive={false}
                    />
                  )}
                  <Radar
                    name={`Latest visit (${last ? format(parseISO(last.date), "MMM") : ""})`}
                    dataKey="latest"
                    stroke={SERIES_1}
                    strokeWidth={2}
                    fill={SERIES_1}
                    fillOpacity={0.18}
                    isAnimationActive={false}
                  />
                  <Tooltip
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                          <p className="font-medium text-ink">{payload[0].payload.label}</p>
                          {payload.map((p) => (
                            <p key={String(p.dataKey)} className="mt-0.5 flex items-center gap-1.5 text-slate-600">
                              <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} />
                              {p.name}: <span className="font-semibold text-ink">{p.value}</span>
                            </p>
                          ))}
                        </div>
                      ) : null
                    }
                  />
                  <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: "#475569" }} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Skill breakdown table (also the accessible table view of the radar) */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Skill breakdown</CardTitle>
            <CardDescription>Click a skill to chart its trend</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <Highlight icon={TrendingUp} tone="emerald" title="Strongest skills" items={strongest.map((s) => `${s.label} (${s.latest})`)} />
              <Highlight icon={TrendingDown} tone="amber" title="Coaching focus" items={weakest.map((s) => `${s.label} (${s.latest})`)} />
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 font-medium">Skill</th>
                  <th className="py-2 text-center font-medium">First</th>
                  <th className="py-2 text-center font-medium">Latest</th>
                  <th className="py-2 text-center font-medium">Change</th>
                </tr>
              </thead>
              <tbody>
                {breakdown.map((b) => {
                  const d = b.latest - b.first;
                  return (
                    <tr
                      key={b.key}
                      onClick={() => setMetric(b.key)}
                      className={cn("cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50", metric === b.key && "bg-brand-50")}
                    >
                      <td className="py-2 text-ink">{b.label}</td>
                      <td className="py-2 text-center text-slate-500 tabular-nums">{list.length > 1 ? b.first : "-"}</td>
                      <td className="py-2 text-center font-semibold text-ink tabular-nums">{b.latest}</td>
                      <td
                        className={cn(
                          "py-2 text-center font-medium tabular-nums",
                          d > 0 ? "text-emerald-600" : d < 0 ? "text-red-600" : "text-slate-400",
                        )}
                      >
                        {list.length > 1 ? (d > 0 ? `▲ ${d}` : d < 0 ? `▼ ${-d}` : "-") : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Open action items */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="size-4 text-brand" /> Open action items
            </CardTitle>
            <CardDescription>To review at the next visit</CardDescription>
          </CardHeader>
          <CardContent>
            {openActions.length === 0 ? (
              <p className="text-sm text-slate-500">No open action items.</p>
            ) : (
              <ul className="space-y-3">
                {openActions.map((a) => (
                  <li key={a.id}>
                    <label className="flex cursor-pointer items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-emerald-600"
                        checked={false}
                        disabled={!canCompleteActionItem(me, a.repId)}
                        onChange={() => setActionItemStatus(a.id, "done")}
                      />
                      <span className="text-slate-700">
                        {a.text}
                        <span className="block text-xs text-slate-400">Agreed {format(parseISO(a.createdDate), "MMM d")}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Timeline */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Visit timeline</CardTitle>
          <CardDescription>Most recent first</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="relative space-y-1 border-l border-slate-200 pl-6">
            {[...list].reverse().map((v) => (
              <li key={v.id} className="relative">
                <span className="absolute top-4 -left-[29px] size-2.5 rounded-full bg-brand ring-4 ring-white" />
                <Link href={`/visits/${v.id}`} className="flex items-center gap-4 rounded-lg p-3 hover:bg-slate-50">
                  <div className="w-24 shrink-0 text-sm font-medium text-ink">{format(parseISO(v.date), "MMM d, yyyy")}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-slate-700">
                      {v.customerType}
                      {v.accountsVisited && <> · {v.accountsVisited}</>}
                    </p>
                    {v.developmentAreas && <p className="truncate text-xs text-slate-500">Focus: {v.developmentAreas}</p>}
                  </div>
                  <ScoreBadge score={overallScore(v)} />
                  <ChevronRight className="size-4 text-slate-300" />
                </Link>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}

const signed = (n: number) => {
  const v = Math.round(n * 10) / 10;
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
};

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <Card>
      <CardContent>
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="mt-1 text-3xl font-semibold text-ink tabular-nums">{value}</p>
        <p className="mt-1 text-xs text-slate-500">{sub}</p>
      </CardContent>
    </Card>
  );
}

function Highlight({
  icon: Icon,
  tone,
  title,
  items,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: "emerald" | "amber";
  title: string;
  items: string[];
}) {
  return (
    <div className={cn("rounded-lg p-3", tone === "emerald" ? "bg-emerald-50" : "bg-amber-50")}>
      <p className={cn("flex items-center gap-1.5 text-xs font-medium", tone === "emerald" ? "text-emerald-700" : "text-amber-800")}>
        <Icon className="size-3.5" /> {title}
      </p>
      <ul className="mt-1.5 space-y-0.5 text-sm text-slate-700">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}
