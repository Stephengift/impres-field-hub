"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEMO_DIRECTOR, DEMO_MANAGER, DEMO_PASSWORD, reps } from "@/lib/demo-data";
import { homeFor } from "@/lib/permissions";
import { useData } from "@/lib/store";

/** Testing accounts shown on the page so the demo is quick to drive. */
const DEMO_REP = reps.find((r) => r.id === "rep-sarah")!;

const DEMO_ACCOUNTS = [
  { email: DEMO_MANAGER.email, name: DEMO_MANAGER.name, role: "Manager", sees: "Their whole team, can record and edit visits" },
  { email: DEMO_REP.email, name: DEMO_REP.name, role: "Rep", sees: "Only her own finalised visits, no private notes" },
  { email: DEMO_DIRECTOR.email, name: DEMO_DIRECTOR.name, role: "Director", sees: "The whole region, read-only" },
];

export default function LoginPage() {
  const { me, signIn } = useData();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Already signed in: go to the home page for this role
  useEffect(() => {
    if (me) router.replace(homeFor(me));
  }, [me, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const user = await signIn(email, password);
      router.replace(homeFor(user));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Image src="/impres-logo-dark.svg" alt="IMPRES" width={140} height={42} priority unoptimized className="mx-auto" />
          <p className="mt-3 text-sm text-[#5f6368]">Field Performance Hub</p>
        </div>

        <Card>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <h1 className="text-lg font-semibold text-ink">Sign in</h1>
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="username" className="h-10" value={email}
                  onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" autoComplete="current-password" className="h-10" value={password}
                  onChange={(e) => setPassword(e.target.value)} required />
              </div>
              {error && (
                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
                  {error}
                </p>
              )}
              <Button type="submit" className="h-10 w-full bg-brand hover:bg-brand-dark" disabled={busy}>
                <LogIn /> {busy ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Testing aid: click an account to fill the form */}
        <Card>
          <CardContent className="space-y-3">
            <div>
              <p className="text-sm font-medium text-ink">Demo accounts</p>
              <p className="text-xs text-slate-500">
                For testing, every account uses the password <span className="font-mono font-medium text-ink">{DEMO_PASSWORD}</span>.
                Each rep can also sign in as firstname@impres.demo.
              </p>
            </div>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((a) => (
                <button
                  key={a.email}
                  type="button"
                  onClick={() => {
                    setEmail(a.email);
                    setPassword(DEMO_PASSWORD);
                    setError("");
                  }}
                  className="flex w-full items-center gap-3 rounded-xl bg-white/60 px-3 py-2.5 text-left ring-1 ring-slate-200 transition-colors hover:bg-brand-50 hover:ring-brand/30"
                >
                  <span className="w-16 shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-center text-xs font-medium text-brand-dark">
                    {a.role}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">
                      {a.name} <span className="font-normal text-slate-500">· {a.email}</span>
                    </span>
                    <span className="block text-xs text-slate-500">{a.sees}</span>
                  </span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
