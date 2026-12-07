"use client";

import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, ClipboardPlus, History, LayoutDashboard, RotateCcw, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useData } from "@/lib/store";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/visits/new", label: "New Field Visit", icon: ClipboardPlus },
  { href: "/reps", label: "Representatives", icon: Users },
  { href: "/visits", label: "Visit History", icon: History },
  { href: "/insights", label: "Team Insights", icon: BarChart3 },
];

function isActive(pathname: string, href: string) {
  if (href === "/" || href === "/visits/new") return pathname === href;
  if (href === "/visits") return pathname.startsWith("/visits") && pathname !== "/visits/new";
  return pathname.startsWith(href);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { resetDemoData, ready } = useData();

  function handleReset() {
    if (!window.confirm("Reset all data to the original demo data? Visits you added will be removed.")) return;
    resetDemoData();
    toast.success("Demo data restored");
  }

  return (
    <div className="app-backdrop flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-white/60 bg-white/55 text-[#3c4043] backdrop-blur-xl">
        <div className="px-6 pt-6 pb-6">
          {/* IMPRES logo from impres.com, recoloured black for the light sidebar (public/impres-logo-dark.svg) */}
          <Image src="/impres-logo-dark.svg" alt="IMPRES" width={128} height={38} priority unoptimized />
          <p className="mt-2 text-sm text-[#5f6368]">Field Performance Hub</p>
        </div>

        {/* usePathname() must sit inside Suspense in Next.js 16; the fallback is the same nav without a highlight */}
        <Suspense fallback={<NavLinks pathname="" />}>
          <ActiveNavLinks />
        </Suspense>

        <div className="mx-3 mb-3 rounded-2xl bg-white/50 px-4 py-3 ring-1 ring-white/70 backdrop-blur-xl">
          <p className="text-sm font-medium text-ink">Alex Morgan</p>
          <p className="text-xs text-[#5f6368]">District Sales Manager · Eastern Canada</p>
          <button
            onClick={handleReset}
            className="mt-3 flex items-center gap-1.5 text-xs text-brand hover:text-brand-dark"
          >
            <RotateCcw className="size-3" />
            Reset demo data
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        {/* Pages render only in the browser, once localStorage data is loaded.
            (Data and "today" both live in the browser, so there is nothing useful to pre-render.) */}
        <div className="mx-auto max-w-7xl px-8 py-8">{ready ? children : <PageSkeleton />}</div>
      </main>
    </div>
  );
}

function ActiveNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}

function NavLinks({ pathname }: { pathname: string }) {
  return (
    <nav className="flex-1 space-y-0.5 px-3">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex h-10 items-center gap-4 rounded-full px-4 text-sm transition-colors",
              active ? "bg-brand-50 font-semibold text-brand-dark" : "font-medium hover:bg-[#e8eaed] hover:text-ink",
            )}
          >
            <Icon className={cn("size-[18px]", active ? "text-brand-dark" : "text-[#5f6368]")} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-8" aria-label="Loading">
      <div className="h-16 w-72 rounded-lg bg-slate-200" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-32 rounded-xl bg-slate-200" />
        ))}
      </div>
      <div className="h-80 rounded-xl bg-slate-200" />
    </div>
  );
}
