"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Lock } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { NotAllowed } from "@/components/not-allowed";
import { VisitForm } from "@/components/visit-form";
import { cn } from "@/lib/utils";
import { useData } from "@/lib/store";

export default function EditVisitPage() {
  const { id } = useParams<{ id: string }>();
  const { visits, archivedVisits, can } = useData();
  const visit = visits.find((v) => v.id === id) ?? archivedVisits.find((v) => v.id === id);

  if (!can("editVisit")) return <NotAllowed what="edit field visits" />;

  // Layer 1 of the lock: a finalised (or archived) visit has no edit screen at all.
  if (!visit || visit.finalizedAt || visit.archivedAt) {
    return (
      <div className="py-20 text-center">
        <Lock className="mx-auto size-8 text-slate-400" />
        <h1 className="mt-3 text-xl font-semibold text-ink">
          {!visit ? "Visit not found" : visit.finalizedAt ? "This visit is finalised" : "This visit is archived"}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {!visit
            ? "It may have been removed when the demo data was reset."
            : visit.finalizedAt
              ? "Finalised visits are locked so the record can't change after it's been agreed with the rep."
              : "Restore it from the visit page before making changes."}
        </p>
        <Link href={visit ? `/visits/${visit.id}` : "/visits"} className={cn(buttonVariants({ variant: "outline" }), "mt-6")}>
          {visit ? "Back to the visit" : "Back to visit history"}
        </Link>
      </div>
    );
  }

  return (
    // key: start a fresh form if the visit changes
    <Suspense>
      <VisitForm key={visit.id} editing={visit} />
    </Suspense>
  );
}
