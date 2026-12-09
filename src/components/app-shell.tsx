"use client";

import { Suspense, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  ClipboardPlus,
  Database,
  HardDrive,
  History,
  LayoutDashboard,
  LogOut,
  RotateCcw,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ROLE_LABEL, type SessionUser } from "@/lib/permissions";
import { useData } from "@/lib/store";

type NavItem = { href: string; label: string; icon: typeof LayoutDashboard };

/** Hidden so nobody using a shared link can wipe the data. Set to true to show it again. */
const SHOW_RESET_BUTTON = false;

/** Navigation per role (docs/DESIGN.md section 3). */
function navFor(me: SessionUser | null): NavItem[] {
  if (!me) return [];
  if (me.role === "rep") {
    return [
      { href: `/reps/${me.id}`, label: "My Performance", icon: TrendingUp },
      { href: "/visits", label: "My Visits", icon: History },
    ];
  }
  return [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    ...(me.role === "manager" ? [{ href: "/visits/new", label: "New Field Visit", icon: ClipboardPlus }] : []),
    { href: "/reps", label: "Representatives", icon: Users },
    { href: "/visits", label: "Visit History", icon: History },
    { href: "/insights", label: "Team Insights", icon: BarChart3 },
  ];
}

function isActive(pathname: string, href: string) {
  if (href === "/" || href === "/visits/new") return pathname === href;
  if (href === "/visits") return pathname.startsWith("/visits") && pathname !== "/visits/new";
  return pathname.startsWith(href);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  // usePathname() must sit inside Suspense in Next.js 16. Pages only render in the browser anyway.
  return (
    <Suspense fallback={<div className="app-backdrop min-h-screen" />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { resetDemoData, signOut, ready, me, can, source, sourceReason } = useData();
  const pathname = usePathname();
  const router = useRouter();
  const onLoginPage = pathname === "/login";

  // Signed out: every page except sign-in sends you to sign in.
  useEffect(() => {
    if (ready && !me && !onLoginPage) router.replace("/login");
  }, [ready, me, onLoginPage, router]);

  if (onLoginPage) {
    return <div className="app-backdrop min-h-screen">{ready && children}</div>;
  }

  async function handleReset() {
    if (!window.confirm("Reset all data to the original demo data? Visits you added will be removed.")) return;
    try {
      await resetDemoData();
      toast.success("Demo data restored");
    } catch (error) {
      toast.error("Not reset", { description: (error as Error).message });
    }
  }

  async function handleSignOut() {
    await signOut();
    router.replace("/login");
  }

  return (
    <div className="app-backdrop flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-white/60 bg-white/55 text-[#3c4043] backdrop-blur-xl">
        <div className="px-6 pt-6 pb-6">
          {/* IMPRES logo from impres.com, recoloured black for the light sidebar (public/impres-logo-dark.svg) */}
          <Image src="/impres-logo-dark.svg" alt="IMPRES" width={128} height={38} priority unoptimized />
          <p className="mt-2 text-sm text-[#5f6368]">Field Performance Hub</p>
        </div>

        <NavLinks items={navFor(me)} pathname={pathname} />

        {me && (
          <div className="mx-3 mb-3 rounded-2xl bg-white/50 px-4 py-3 ring-1 ring-white/70 backdrop-blur-xl">
            <p className="text-sm font-medium text-ink">{me.name}</p>
            <p className="text-xs text-[#5f6368]">
              {ROLE_LABEL[me.role]}
              {me.role !== "rep" && " · Eastern Canada"}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <button onClick={handleSignOut} className="flex items-center gap-1.5 text-xs text-brand hover:text-brand-dark">
                <LogOut className="size-3" />
                Sign out
              </button>
              {SHOW_RESET_BUTTON && can("resetDemoData") && (
                <button onClick={handleReset} className="flex items-center gap-1.5 text-xs text-brand hover:text-brand-dark">
                  <RotateCcw className="size-3" />
                  Reset demo data
                </button>
              )}
            </div>
            {ready && (
              <p
                className="mt-2 flex items-center gap-1.5 text-[11px] text-[#5f6368]"
                title={source === "database" ? "Saved in PostgreSQL (Supabase)" : sourceReason}
              >
                {source === "database" ? (
                  <>
                    <Database className="size-3 text-[#188038]" /> Connected to database
                  </>
                ) : (
                  <>
                    <HardDrive className="size-3 text-[#b06000]" /> Saved in this browser
                  </>
                )}
              </p>
            )}
          </div>
        )}
      </aside>

      <main className="min-w-0 flex-1">
        {/* Pages render only in the browser, once the user and their data have loaded.
            ("Today" lives in the browser too, so there is nothing useful to pre-render.) */}
        <div className="mx-auto max-w-7xl px-8 py-8">{ready && me ? children : <PageSkeleton />}</div>
      </main>
    </div>
  );
}

function NavLinks({ items, pathname }: { items: NavItem[]; pathname: string }) {
  return (
    <nav className="flex-1 space-y-0.5 px-3">
      {items.map(({ href, label, icon: Icon }) => {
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
