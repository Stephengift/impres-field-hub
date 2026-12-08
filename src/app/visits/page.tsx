"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ArchiveRestore, ArrowDown, Lock, ArrowUp, ArrowUpDown, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RepAvatar } from "@/components/rep-avatar";
import { ScoreBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";
import { useData } from "@/lib/store";
import { overallScore, type CustomerType, type Division } from "@/lib/types";

const CUSTOMER_TYPES: CustomerType[] = ["Physician", "Pharmacist", "Hospital / Procurement", "Clinic"];
type SortKey = "date" | "score" | "rep";

const selectClass =
  "h-9 rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export default function VisitHistoryPage() {
  // useSearchParams needs a Suspense boundary in Next.js
  return (
    <Suspense>
      <VisitHistory />
    </Suspense>
  );
}

function VisitHistory() {
  const { reps, visits, archivedVisits, actionItems, setVisitArchived, me, can } = useData();
  const router = useRouter();
  const params = useSearchParams();

  const [query, setQuery] = useState("");
  const [repId, setRepId] = useState(params.get("rep") ?? "");
  const [division, setDivision] = useState<Division | "">("");
  const [customerType, setCustomerType] = useState<CustomerType | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [minScore, setMinScore] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "date", dir: "desc" });

  const repById = useMemo(() => new Map(reps.map((r) => [r.id, r])), [reps]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = showArchived ? [...visits, ...archivedVisits] : visits;
    const filtered = source
      .map((v) => ({ visit: v, rep: repById.get(v.repId), score: overallScore(v) }))
      .filter(({ visit: v, rep, score }) => {
        if (!rep) return false;
        if (repId && v.repId !== repId) return false;
        if (division && rep.division !== division) return false;
        if (customerType && v.customerType !== customerType) return false;
        if (from && v.date < from) return false;
        if (to && v.date > to) return false;
        if (minScore && score < Number(minScore)) return false;
        if (q) {
          const haystack = [rep.name, rep.territory, v.accountsVisited, v.strengths, v.developmentAreas, v.notes]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });

    const dir = sort.dir === "asc" ? 1 : -1;
    return filtered.sort((a, b) => {
      if (sort.key === "score") return (a.score - b.score) * dir || b.visit.date.localeCompare(a.visit.date);
      if (sort.key === "rep") return a.rep!.name.localeCompare(b.rep!.name) * dir || b.visit.date.localeCompare(a.visit.date);
      return a.visit.date.localeCompare(b.visit.date) * dir;
    });
  }, [visits, archivedVisits, showArchived, repById, query, repId, division, customerType, from, to, minScore, sort]);

  const openActionsByVisit = useMemo(() => {
    const m = new Map<string, number>();
    actionItems.forEach((a) => a.status === "open" && m.set(a.visitId, (m.get(a.visitId) ?? 0) + 1));
    return m;
  }, [actionItems]);

  const filtersActive = Boolean(query || repId || division || customerType || from || to || minScore);
  const avg = rows.length ? rows.reduce((s, r) => s + r.score, 0) / rows.length : 0;

  function clearFilters() {
    setQuery("");
    setRepId("");
    setDivision("");
    setCustomerType("");
    setFrom("");
    setTo("");
    setMinScore("");
  }

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "rep" ? "asc" : "desc" }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{me?.role === "rep" ? "My Visits" : "Visit History"}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {me?.role === "rep"
              ? "Your field visits, shared once your manager has finalised them."
              : me?.role === "director"
                ? "Every field visit in your region (read-only)."
                : "Search and filter every field visit you\u2019ve recorded."}
          </p>
        </div>
        {can("createVisit") && (
          <Link href="/visits/new" className={cn(buttonVariants({ size: "lg" }), "bg-brand px-4 hover:bg-brand-dark")}>
            <Plus /> New Field Visit
          </Link>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="space-y-3">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="h-10 pl-9"
              placeholder="Search by rep, territory, account or notes…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select className={selectClass} value={repId} onChange={(e) => setRepId(e.target.value)} aria-label="Representative">
              <option value="">All reps</option>
              {reps.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <select
              className={selectClass}
              value={division}
              onChange={(e) => setDivision(e.target.value as Division | "")}
              aria-label="Division"
            >
              <option value="">All divisions</option>
              <option>Pharma</option>
              <option>Medical Devices</option>
            </select>
            <select
              className={selectClass}
              value={customerType}
              onChange={(e) => setCustomerType(e.target.value as CustomerType | "")}
              aria-label="Customer type"
            >
              <option value="">All customer types</option>
              {CUSTOMER_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select className={selectClass} value={minScore} onChange={(e) => setMinScore(e.target.value)} aria-label="Minimum score">
              <option value="">Any score</option>
              <option value="4">4.0 and above</option>
              <option value="3">3.0 and above</option>
              <option value="2">2.0 and above</option>
            </select>
            <div className="flex items-center gap-1.5 text-sm text-slate-500">
              <Input type="date" className="h-9 w-38" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
              to
              <Input type="date" className="h-9 w-38" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
            </div>
            {archivedVisits.length > 0 && (
              <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  className="size-4 accent-[#1a73e8]"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                />
                Show archived ({archivedVisits.length})
              </label>
            )}
            {filtersActive && (
              <button onClick={clearFilters} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-ink">
                <X className="size-4" /> Clear filters
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Results */}
      <Card>
        <CardContent>
          <p className="mb-3 text-sm text-slate-500">
            Showing <span className="font-medium text-ink">{rows.length}</span> of{" "}
            {visits.length + (showArchived ? archivedVisits.length : 0)} visits
            {rows.length > 0 && (
              <>
                {" "}
                · average score <span className="font-medium text-ink">{avg.toFixed(1)}</span>
              </>
            )}
          </p>
          {rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No visits match these filters.{" "}
              <button onClick={clearFilters} className="font-medium text-brand hover:underline">
                Clear filters
              </button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <SortHead label="Date" k="date" sort={sort} onClick={toggleSort} />
                  <SortHead label="Representative" k="rep" sort={sort} onClick={toggleSort} />
                  <TableHead>Customer</TableHead>
                  <TableHead>Accounts visited</TableHead>
                  <TableHead className="text-center">Open actions</TableHead>
                  <SortHead label="Score" k="score" sort={sort} onClick={toggleSort} className="text-center" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ visit: v, rep, score }) => (
                  <TableRow
                    key={v.id}
                    className={cn("cursor-pointer", v.archivedAt && "bg-slate-50/70 text-slate-400 [&_p]:text-slate-400")}
                    onClick={() => router.push(`/visits/${v.id}`)}
                  >
                    <TableCell className="whitespace-nowrap text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        {format(parseISO(v.date), "MMM d, yyyy")}
                        {v.finalizedAt && (
                          <Lock className="size-3 text-slate-400" aria-label="Finalised" />
                        )}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <RepAvatar rep={rep!} size="sm" />
                        <div>
                          <p className="font-medium text-ink">{rep!.name}</p>
                          <p className="text-xs text-slate-500">{rep!.division}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-slate-600">{v.customerType}</TableCell>
                    <TableCell className="max-w-72 truncate text-slate-600">{v.accountsVisited || "-"}</TableCell>
                    <TableCell className="text-center text-slate-600">{openActionsByVisit.get(v.id) ?? "-"}</TableCell>
                    <TableCell className="text-center">
                      {v.archivedAt && can("editVisit") ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation(); // don't open the visit
                            setVisitArchived(v.id, false);
                            toast.success(`Visit with ${rep!.name} restored`);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
                          title="Archived: click to restore"
                        >
                          <ArchiveRestore className="size-3.5" /> Restore
                        </button>
                      ) : (
                        <ScoreBadge score={score} />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SortHead({
  label,
  k,
  sort,
  onClick,
  className,
}: {
  label: string;
  k: SortKey;
  sort: { key: SortKey; dir: "asc" | "desc" };
  onClick: (k: SortKey) => void;
  className?: string;
}) {
  const active = sort.key === k;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead className={className}>
      <button
        onClick={() => onClick(k)}
        className={cn("inline-flex items-center gap-1 hover:text-ink", active && "text-ink")}
      >
        {label}
        <Icon className={cn("size-3.5", !active && "text-slate-300")} />
      </button>
    </TableHead>
  );
}
