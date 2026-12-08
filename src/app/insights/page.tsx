"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { Award, GraduationCap, Lightbulb, TrendingDown, TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RepAvatar } from "@/components/rep-avatar";
import { cn } from "@/lib/utils";
import { NotAllowed } from "@/components/not-allowed";
import { useData, visitsFor } from "@/lib/store";
import { CATEGORIES, SCALE, overallScore, type CategoryKey, type Division, type Rep, type Visit } from "@/lib/types";

// Validated chart palette (dataviz reference palette)
const SERIES_1 = "#257de0"; // blue: Pharma / single series
const SERIES_2 = "#f47230"; // orange: Medical Devices
const AXIS = "#94a3b8";
const GRID = "#e2e8f0";
// Sequential blue ramp for 1–5 ratings (light = low, dark = high)
const HEAT: Record<number, { bg: string; fg: string }> = {
  1: { bg: "#cce3fd", fg: "#0f172a" },
  2: { bg: "#84b9f3", fg: "#0f172a" },
  3: { bg: "#338ced", fg: "#ffffff" },
  4: { bg: "#1b64be", fg: "#ffffff" },
  5: { bg: "#0e3d7e", fg: "#ffffff" },
};

const SHORT_LABEL: Record<CategoryKey, string> = {
  promotionalData: "Promo data",
  studyAids: "Study aids",
  objectionHandling: "Objections",
  preCallPlanning: "Planning",
  openingEngagement: "Opening",
  closing: "Closing",
  compliance: "Compliance",
};

type DivisionFilter = "All" | Division;
const MIN_VISITS_PER_MONTH = 3;

interface RepRow {
  rep: Rep;
  first?: Visit;
  last?: Visit;
  prev?: Visit;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round1 = (n: number) => Math.round(n * 10) / 10;

export default function InsightsPage() {
  const { can } = useData();
  return can("viewInsights") ? <Insights /> : <NotAllowed what="view team insights" />;
}

function Insights() {
  const { reps, visits } = useData();
  const [division, setDivision] = useState<DivisionFilter>("All");
  const [hover, setHover] = useState<{ repId: string; key: CategoryKey } | null>(null);

  const rows = useMemo<RepRow[]>(
    () =>
      reps
        .filter((r) => division === "All" || r.division === division)
        .map((rep) => {
          const list = visitsFor(visits, rep.id);
          return { rep, first: list[0], last: list[list.length - 1], prev: list[list.length - 2] };
        })
        .filter((r) => r.last)
        .sort((a, b) => overallScore(b.last!) - overallScore(a.last!)),
    [reps, visits, division],
  );

  // Team average per skill, based on each rep's latest visit
  const skillAvgs = CATEGORIES.map((c) => ({
    key: c.key,
    label: c.label,
    short: SHORT_LABEL[c.key],
    avg: round1(avg(rows.map((r) => r.last!.ratings[c.key]))),
    firstAvg: round1(avg(rows.map((r) => r.first!.ratings[c.key]))),
    atOrBelow3: rows.filter((r) => r.last!.ratings[c.key] <= 3).length,
  }));
  const weakest = [...skillAvgs].sort((a, b) => a.avg - b.avg)[0];
  const strongest = [...skillAvgs].sort((a, b) => b.avg - a.avg)[0];
  const mostImprovedSkill = [...skillAvgs].sort((a, b) => b.avg - b.firstAvg - (a.avg - a.firstAvg))[0];

  const repChanges = rows.map((r) => ({ rep: r.rep, change: round1(overallScore(r.last!) - overallScore(r.first!)) }));
  const biggestGain = [...repChanges].sort((a, b) => b.change - a.change)[0];
  const biggestDrop = [...repChanges].sort((a, b) => a.change - b.change)[0];

  // Division comparison (only meaningful when showing both)
  const divisionData = CATEGORIES.map((c) => {
    const by = (d: Division) => round1(avg(rows.filter((r) => r.rep.division === d).map((r) => r.last!.ratings[c.key])));
    return { short: SHORT_LABEL[c.key], label: c.label, Pharma: by("Pharma"), "Medical Devices": by("Medical Devices"), Team: skillAvgs.find((s) => s.key === c.key)!.avg };
  });

  // Team average overall score by month
  const repIds = new Set(rows.map((r) => r.rep.id));
  const byMonth = new Map<string, number[]>();
  visits
    .filter((v) => repIds.has(v.repId))
    .forEach((v) => {
      const m = v.date.slice(0, 7);
      byMonth.set(m, [...(byMonth.get(m) ?? []), overallScore(v)]);
    });
  const monthly = [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([m, scores]) => ({ month: format(parseISO(`${m}-01`), "MMM"), avg: round1(avg(scores)), n: scores.length }))
    .filter((m) => m.n >= MIN_VISITS_PER_MONTH); // a month with 1–2 visits would make the team average swing misleadingly

  const hovered = hover ? rows.find((r) => r.rep.id === hover.repId) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Team Insights</h1>
          <p className="mt-1 text-sm text-slate-500">
            Is it a person problem or a team problem? Based on each rep&apos;s most recent field visit.
          </p>
        </div>
        <DivisionToggle value={division} onChange={setDivision} />
      </div>

      {/* Auto-generated insights */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Insight
          icon={GraduationCap}
          tone="amber"
          title="Team training opportunity"
          headline={`${weakest.label}`}
          body={`Lowest team average at ${weakest.avg.toFixed(1)}. ${weakest.atOrBelow3} of ${rows.length} reps rate 3 or below, so this is a team-wide gap. Consider a group workshop rather than one-to-one coaching.`}
        />
        <Insight
          icon={Award}
          tone="emerald"
          title="Team strength"
          headline={strongest.label}
          body={`Highest team average at ${strongest.avg.toFixed(1)}. Use top performers here as peer coaches.`}
        />
        <Insight
          icon={TrendingUp}
          tone="brand"
          title="Coaching win"
          headline={`${biggestGain.rep.name} (+${biggestGain.change.toFixed(1)})`}
          body={`Biggest improvement since their first recorded visit. The most-improved skill across the team is ${mostImprovedSkill.label} (${mostImprovedSkill.firstAvg.toFixed(1)} → ${mostImprovedSkill.avg.toFixed(1)}).`}
        />
        <Insight
          icon={TrendingDown}
          tone="red"
          title="Needs support"
          headline={biggestDrop.change < 0 ? `${biggestDrop.rep.name} (${biggestDrop.change.toFixed(1)})` : "No declining reps"}
          body={
            biggestDrop.change < 0
              ? "Largest drop since their first recorded visit. Review workload and agree a structured development plan."
              : "Every rep has held or improved their score since their first visit."
          }
          href={biggestDrop.change < 0 ? `/reps/${biggestDrop.rep.id}` : undefined}
        />
      </div>

      {/* Heatmap */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Skills heatmap</CardTitle>
          <CardDescription>Latest rating per rep and skill · darker = stronger · hover a cell for detail</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0.5 text-sm">
              <thead>
                <tr>
                  <th className="pb-2 text-left text-xs font-medium text-slate-500">Representative</th>
                  {CATEGORIES.map((c) => (
                    <th key={c.key} className="pb-2 text-center text-xs font-medium text-slate-500" title={c.label}>
                      {SHORT_LABEL[c.key]}
                    </th>
                  ))}
                  <th className="pb-2 pl-3 text-center text-xs font-medium text-slate-500">Overall</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ rep, last }) => (
                  <tr key={rep.id}>
                    <td className="pr-3">
                      <Link href={`/reps/${rep.id}`} className="flex items-center gap-2 py-0.5 hover:underline">
                        <RepAvatar rep={rep} size="sm" />
                        <span className="font-medium whitespace-nowrap text-ink">{rep.name}</span>
                      </Link>
                    </td>
                    {CATEGORIES.map((c) => {
                      const v = last!.ratings[c.key];
                      const active = hover?.repId === rep.id && hover.key === c.key;
                      return (
                        <td
                          key={c.key}
                          onMouseEnter={() => setHover({ repId: rep.id, key: c.key })}
                          onMouseLeave={() => setHover(null)}
                          className={cn(
                            "h-10 min-w-16 cursor-default rounded-md text-center font-semibold tabular-nums transition-shadow",
                            active && "ring-2 ring-slate-900 ring-offset-1",
                          )}
                          style={{ backgroundColor: HEAT[v].bg, color: HEAT[v].fg }}
                        >
                          {v}
                        </td>
                      );
                    })}
                    <td className="pl-3 text-center font-semibold text-ink tabular-nums">{overallScore(last!).toFixed(1)}</td>
                  </tr>
                ))}
                <tr>
                  <td className="pt-2 pr-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Team average</td>
                  {skillAvgs.map((s) => (
                    <td
                      key={s.key}
                      className={cn(
                        "pt-2 text-center font-semibold tabular-nums",
                        s.key === weakest.key ? "text-amber-700" : "text-ink",
                      )}
                    >
                      {s.avg.toFixed(1)}
                    </td>
                  ))}
                  <td className="pt-2 pl-3 text-center font-semibold text-ink tabular-nums">
                    {avg(rows.map((r) => overallScore(r.last!))).toFixed(1)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <p className="min-h-5 text-sm text-slate-600">
              {hovered && hover ? (
                <HoverDetail row={hovered} skill={hover.key} />
              ) : (
                <span className="text-slate-400">Hover a cell to see the rating and how it changed since the previous visit.</span>
              )}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>1</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className="h-3 w-6 rounded-sm" style={{ backgroundColor: HEAT[n].bg }} title={`${n}: ${SCALE[n]}`} />
              ))}
              <span>5</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Skill averages */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {division === "All" ? "Skill averages by division" : `Skill averages · ${division}`}
            </CardTitle>
            <CardDescription>Latest visit ratings · dashed line = meets expectations (3)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={divisionData} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 8 }} barGap={2}>
                  <CartesianGrid stroke={GRID} horizontal={false} />
                  <XAxis type="number" domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fill: AXIS, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="short" width={80} tick={{ fill: "#475569", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <ReferenceLine x={3} stroke={AXIS} strokeDasharray="4 4" />
                  <Tooltip
                    cursor={{ fill: "#f1f5f9" }}
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                          <p className="font-medium text-ink">{payload[0].payload.label}</p>
                          {payload.map((p) => (
                            <p key={String(p.dataKey)} className="mt-0.5 flex items-center gap-1.5 text-slate-600">
                              <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} />
                              {p.name}: <span className="font-semibold text-ink">{Number(p.value).toFixed(1)}</span>
                            </p>
                          ))}
                        </div>
                      ) : null
                    }
                  />
                  {division === "All" ? (
                    <>
                      <Bar dataKey="Pharma" fill={SERIES_1} radius={[0, 4, 4, 0]} barSize={9} isAnimationActive={false} />
                      <Bar dataKey="Medical Devices" fill={SERIES_2} radius={[0, 4, 4, 0]} barSize={9} isAnimationActive={false} />
                      <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} formatter={(value) => <span className="text-slate-600">{value}</span>} />
                    </>
                  ) : (
                    <Bar dataKey="Team" name={division} fill={SERIES_1} radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false} />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Team trend */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Team score trend</CardTitle>
            <CardDescription>Average overall score of visits in each month · months with fewer than {MIN_VISITS_PER_MONTH} visits are left out</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthly} margin={{ top: 10, right: 16, bottom: 0, left: -20 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: AXIS, fontSize: 12 }} axisLine={{ stroke: GRID }} tickLine={false} />
                  <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fill: AXIS, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <ReferenceLine y={3} stroke={AXIS} strokeDasharray="4 4" />
                  <Tooltip
                    cursor={{ stroke: AXIS, strokeDasharray: "3 3" }}
                    content={({ active, payload, label }) =>
                      active && payload?.length ? (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                          <p className="font-medium text-ink">{label}</p>
                          <p className="mt-0.5 text-slate-600">
                            Team average: <span className="font-semibold text-ink">{Number(payload[0].value).toFixed(1)}</span>
                          </p>
                          <p className="text-slate-400">{payload[0].payload.n} visits</p>
                        </div>
                      ) : null
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="avg"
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
      </div>
    </div>
  );
}

// ---------- Pieces ----------

function HoverDetail({ row, skill }: { row: RepRow; skill: CategoryKey }) {
  const v = row.last!.ratings[skill];
  const before = row.prev?.ratings[skill];
  const label = CATEGORIES.find((c) => c.key === skill)!.label;
  return (
    <>
      <span className="font-medium text-ink">{row.rep.name}</span> · {label}:{" "}
      <span className="font-semibold text-ink">{v}</span> ({SCALE[v]})
      {before !== undefined && (
        <span className={cn("ml-2 font-medium", v > before ? "text-emerald-600" : v < before ? "text-red-600" : "text-slate-400")}>
          {v > before ? `▲ up from ${before}` : v < before ? `▼ down from ${before}` : "no change"} since previous visit
        </span>
      )}
    </>
  );
}

function DivisionToggle({ value, onChange }: { value: DivisionFilter; onChange: (v: DivisionFilter) => void }) {
  const options: DivisionFilter[] = ["All", "Pharma", "Medical Devices"];
  return (
    <div className="inline-flex rounded-full border border-hairline bg-white p-0.5">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
            value === o ? "bg-brand-50 text-brand-dark" : "text-slate-600 hover:text-ink",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function Insight({
  icon: Icon,
  tone,
  title,
  headline,
  body,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: "amber" | "emerald" | "brand" | "red";
  title: string;
  headline: string;
  body: string;
  href?: string;
}) {
  const tones = {
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
    brand: "bg-brand-50 text-brand-dark",
    red: "bg-red-50 text-red-700",
  }[tone];
  const content = (
    <Card className={cn("h-full", href && "transition-shadow hover:shadow-md")}>
      <CardContent className="space-y-2">
        <div className="flex items-center gap-2">
          <span className={cn("rounded-md p-1.5", tones)}>
            <Icon className="size-4" />
          </span>
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{title}</p>
          <Lightbulb className="ml-auto size-3.5 text-slate-300" aria-label="Auto-generated insight" />
        </div>
        <p className="font-semibold text-ink">{headline}</p>
        <p className="text-sm text-slate-600">{body}</p>
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{content}</Link> : content;
}
