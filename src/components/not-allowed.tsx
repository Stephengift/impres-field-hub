"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ROLE_LABEL, homeFor } from "@/lib/permissions";
import { useData } from "@/lib/store";

/** Shown when a page isn't available to the signed-in user's role. (The server refuses too.) */
export function NotAllowed({ what }: { what: string }) {
  const { me } = useData();
  return (
    <div className="py-20 text-center">
      <ShieldAlert className="mx-auto size-8 text-slate-400" />
      <h1 className="mt-3 text-xl font-semibold text-ink">Not available for your role</h1>
      <p className="mt-2 text-sm text-slate-500">
        {me ? `${ROLE_LABEL[me.role]}s` : "You"} can&apos;t {what}.
      </p>
      <Link href={me ? homeFor(me) : "/login"} className={cn(buttonVariants({ variant: "outline" }), "mt-6")}>
        Go to my home page
      </Link>
    </div>
  );
}
