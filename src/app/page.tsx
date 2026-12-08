"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  ClipboardList,
  Gauge,
  Minus,
  Plus,
  TrendingDown,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RepAvatar } from "@/components/rep-avatar";
import { ScoreBadge, StatusBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";
import { homeFor } from "@/lib/permissions";
import { daysSince, repStatus, useData, visitsFor, type VisitStatus } from "@/lib/store";
import { overallScore, type Division, type Rep, type Visit } from "@/lib/types";

type DivisionFilter = "All" | Division;

interface RepSummary {
  rep: Rep;
  visits: Visit[];
  last?: Visit;
  latestScore?: number;
  delta?: number; // latest score minus previous score
  status: VisitStatus;
  daysSinceLast?: number;
  declining: boolean; // overall score dropped on each of the last 3 visits
}

const STATUS_ORDER: Record<VisitStatus, number> = { overdue: 0, "never-visited": 1, "due-soon": 2, "on-track": 3 };

function greeting(now: Date) {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function DashboardPage() {
  const { me } = useData();
  const router = useRouter();
  // The dashboard is a team view; a rep's home is their own performance page.
  useEffect(() => {
    if (me?.role === "rep") router.replace(homeFor(me));
  }, [me, router]);
  return me?.role === "rep" ? null : <Dashboard />;
}

function Dashboard() {
  const { reps, visits, actionItems, me, can } = useData();
  const router = useRouter();
  const [division, setDivision] = useState<DivisionFilter>("All");

  const summaries = useMemo<RepSummary[]>(() => {
    return reps
      .filter((r) => division === "All" || r.division === division)
      .map((rep) => {
        const list = visitsFor(visits, rep.id);
        const scores = list.map(overallScore);
        const last = list[list.length - 1];
        const n = scores.length;
        const declining = n >= 4 && scores[n - 1] < scores[n - 2] && scores[n - 2] < scores[n - 3] && scores[n - 3] < scores[n - 4];
        return {
          rep,
          visits: list,
          last,
          latestScore: last ? scores[n - 1] : undefined,
          delta: n >= 2 ? Math.round((scores[n - 1] - scores[n - 2]) * 10) / 10 : undefined,
          status: repStatus(last?.date),
          daysSinceLast: last ? daysSince(last.date) : undefined,
          declining,
        };
      })
      .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.rep.name.localeCompare(b.rep.name));
  }, [reps, visits, division]);

  const repIds = new Set(summaries.map((s) => s.rep.id));
  const teamVisits = visits.filter((v) => repIds.has(v.repId));
  const visitsLast30 = teamVisits.filter((v) => daysSince(v.date) <= 30).length;
  const latestScores = summaries.flatMap((s) => (s.latestScore !== undefined ? [s.latestScore] : []));
  const teamAvg = latestScores.length ? latestScores.reduce((a, b) => a + b, 0) / latestScores.length : 0;
  const prevScores = summaries.flatMap((s) => (s.visits.length >= 2 ? [overallScore(s.visits[s.visits.length - 2])] : []));
  const prevAvg = prevScores.length ? prevScores.reduce((a, b) => a + b, 0) / prevScores.length : teamAvg;
  const overdueCount = summaries.filter((s) => s.status === "overdue").length;
  const dueSoonCount = summaries.filter((s) => s.status === "due-soon").length;
  const openActions = actionItems.filter((a) => a.status === "open" && repIds.has(a.repId)).length;

  const attention = summaries.filter((s) => s.status === "overdue" || s.status === "due-soon" || s.declining);
  const recent = [...teamVisits].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const repById = new Map(reps.map((r) => [r.id, r]));

  return (
    <div className="space-y-8">
      {/* Hero header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1a73e8] via-[#3b6ff0] to-[#5b4fe6] px-8 py-8 text-white shadow-lg shadow-blue-900/10">
        {/* Soft Google-colour glows */}
        <div className="pointer-events-none absolute -top-16 -right-10 size-64 rounded-full bg-[#fbbc05] opacity-30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/3 size-64 rounded-full bg-[#34a853] opacity-25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-10 size-56 rounded-full bg-[#ea4335] opacity-20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm font-medium text-white/75">{format(new Date(), "EEEE, MMMM d, yyyy")}</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">{greeting(new Date())}, {me?.name.split(" ")[0]} 👋</h1>
            <p className="mt-2 max-w-md text-sm text-white/80">
              {overdueCount > 0
                ? `${overdueCount} rep${overdueCount > 1 ? "s are" : " is"} overdue for a field visit. Let's keep the coaching on track.`
                : "Everyone is within their 4–6 week visit cadence. Nice work."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <DivisionToggle value={division} onChange={setDivision} />
            {can("createVisit") && (
              <Link
                href="/visits/new"
                className={cn(buttonVariants({ size: "lg" }), "h-10 bg-white px-5 font-semibold text-[#1a73e8] shadow-sm hover:bg-white/90")}
              >
                <Plus /> New Field Visit
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi color="blue" icon={CalendarCheck} label="Visits (last 30 days)" value={String(visitsLast30)} hint={`across ${summaries.length} reps`} />
        <Kpi
          color="green"
          icon={Gauge}
          label="Team average score"
          value={teamAvg.toFixed(1)}
          hint={<Delta value={Math.round((teamAvg - prevAvg) * 10) / 10} suffix="vs previous visits" />}
        />
        <Kpi color="red" icon={AlertTriangle} label="Overdue visits" value={String(overdueCount)} hint={`${dueSoonCount} more due soon`} />
        <Kpi color="yellow" icon={ClipboardList} label="Open action items" value={String(openActions)} hint="coaching commitments in progress" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Needs attention */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">Needs attention</CardTitle>
            <CardDescription>Based on the 4–6 week visit cadence and score trends</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {attention.length === 0 && <p className="text-sm text-slate-500">Everyone is on track. 🎉</p>}
            {attention.map((s) => (
              <div key={s.rep.id} className="flex items-center gap-3 rounded-xl border border-white/80 bg-white/60 p-3">
                <RepAvatar rep={s.rep} size="sm" />
                <div className="min-w-0 flex-1">
                  <Link href={`/reps/${s.rep.id}`} className="text-sm font-medium text-ink hover:underline">
                    {s.rep.name}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {s.status === "overdue" && <span className="text-red-600">Overdue: last visit {s.daysSinceLast} days ago</span>}
                    {s.status === "due-soon" && (
                      <span className="text-amber-700">Due within {Math.max(42 - (s.daysSinceLast ?? 0), 0)} days</span>
                    )}
                    {s.status !== "overdue" && s.status !== "due-soon" && s.declining && (
                      <span className="inline-flex items-center gap-1 text-red-600">
                        <TrendingDown className="size-3" /> Score down 3 visits in a row
                      </span>
                    )}
                  </p>
                </div>
                {can("createVisit") ? (
                  <Link
                    href={`/visits/new?rep=${s.rep.id}`}
                    className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                  >
                    Start visit
                  </Link>
                ) : (
                  <Link href={`/reps/${s.rep.id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                    View
                  </Link>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Recent visits */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Recent visits</CardTitle>
            <CardDescription>Your latest field visits</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100">
            {recent.map((v) => {
              const rep = repById.get(v.repId);
              if (!rep) return null;
              return (
                <Link key={v.id} href={`/visits/${v.id}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0 hover:opacity-80">
                  <RepAvatar rep={rep} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{rep.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {format(parseISO(v.date), "MMM d")} · {v.customerType} · {v.accountsVisited}
                    </p>
                  </div>
                  <ScoreBadge score={overallScore(v)} />
                </Link>
              );
            })}
            <Link href="/visits" className="flex items-center gap-1 pt-3 text-sm font-medium text-brand hover:text-brand-dark">
              View all visits <ArrowRight className="size-4" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Team table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">My team</CardTitle>
          <CardDescription>Click a representative to open their profile</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Representative</TableHead>
                <TableHead>Division</TableHead>
                <TableHead>Territory</TableHead>
                <TableHead>Last visit</TableHead>
                <TableHead className="text-center">Latest score</TableHead>
                <TableHead>Change</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summaries.map((s) => (
                <TableRow key={s.rep.id} className="cursor-pointer" onClick={() => router.push(`/reps/${s.rep.id}`)}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <RepAvatar rep={s.rep} size="sm" />
                      <span className="font-medium text-ink">{s.rep.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-slate-600">{s.rep.division}</TableCell>
                  <TableCell className="text-slate-600">{s.rep.territory}</TableCell>
                  <TableCell className="text-slate-600">
                    {s.last ? (
                      <>
                        {format(parseISO(s.last.date), "MMM d")}
                        <span className="text-slate-400"> · {s.daysSinceLast}d ago</span>
                      </>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                  <TableCell className="text-center">
                    {s.latestScore !== undefined ? <ScoreBadge score={s.latestScore} /> : "-"}
                  </TableCell>
                  <TableCell>{s.delta !== undefined ? <Delta value={s.delta} /> : "-"}</TableCell>
                  <TableCell>
                    <StatusBadge status={s.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// ---------- Small pieces ----------

function DivisionToggle({ value, onChange }: { value: DivisionFilter; onChange: (v: DivisionFilter) => void }) {
  const options: DivisionFilter[] = ["All", "Pharma", "Medical Devices"];
  return (
    <div className="inline-flex rounded-full bg-white/15 p-1 ring-1 ring-white/25 backdrop-blur">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
            value === o ? "bg-white text-[#1a73e8] shadow-sm" : "text-white/85 hover:text-white",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

// Google's four brand colours, one per KPI
const KPI_COLORS = {
  blue: { solid: "#4285f4", tint: "from-[#4285f4]/10" },
  green: { solid: "#34a853", tint: "from-[#34a853]/10" },
  red: { solid: "#ea4335", tint: "from-[#ea4335]/10" },
  yellow: { solid: "#fbbc05", tint: "from-[#fbbc05]/15" },
} as const;

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  color,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint: React.ReactNode;
  color: keyof typeof KPI_COLORS;
}) {
  const c = KPI_COLORS[color];
  return (
    <Card className={cn("relative overflow-hidden bg-gradient-to-br to-white/40 to-60%", c.tint)}>
      <div className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: c.solid }} />
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600">{label}</p>
          <span className="flex size-9 items-center justify-center rounded-full text-white shadow-sm" style={{ backgroundColor: c.solid }}>
            <Icon className="size-[18px]" />
          </span>
        </div>
        <p className="text-4xl font-semibold tracking-tight text-ink tabular-nums">{value}</p>
        <div className="text-xs text-slate-500">{hint}</div>
      </CardContent>
    </Card>
  );
}

function Delta({ value, suffix }: { value: number; suffix?: string }) {
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  const tone = value > 0 ? "text-emerald-600" : value < 0 ? "text-red-600" : "text-slate-400";
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-medium tabular-nums", tone)}>
      <Icon className="size-3.5" />
      {value > 0 ? "+" : ""}
      {value.toFixed(1)}
      {suffix && <span className="ml-1 font-normal text-slate-500">{suffix}</span>}
    </span>
  );
}
