"use client";

import { Suspense } from "react";
import { NotAllowed } from "@/components/not-allowed";
import { VisitForm } from "@/components/visit-form";
import { useData } from "@/lib/store";

export default function NewVisitPage() {
  const { can } = useData();
  if (!can("createVisit")) return <NotAllowed what="record field visits" />;
  // The form reads ?rep= with useSearchParams, which needs a Suspense boundary in Next.js
  return (
    <Suspense>
      <VisitForm />
    </Suspense>
  );
}
