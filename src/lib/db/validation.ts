import { z } from "zod";
import { CATEGORIES, type CategoryKey } from "@/lib/types";

/**
 * Server-side checks on everything the browser sends (enforcement layer 3 in docs/DESIGN.md).
 * The database checks again with its own constraints (layer 5).
 */

const id = z.string().min(1).max(100);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
const score = z.number().int().min(1).max(5);
const categoryKeys = CATEGORIES.map((c) => c.key) as [CategoryKey, ...CategoryKey[]];

export const VisitInput = z.object({
  id,
  repId: id,
  date: isoDate,
  customerType: z.enum(["Physician", "Pharmacist", "Hospital / Procurement", "Clinic"]),
  accountsVisited: z.string().max(2000),
  ratings: z.record(z.enum(categoryKeys), score), // every category must be rated
  strengths: z.string().max(5000),
  developmentAreas: z.string().max(5000),
  notes: z.string().max(5000),
  nextVisitDate: isoDate,
});

export const ActionItemInput = z.object({
  id,
  repId: id,
  visitId: id,
  text: z.string().trim().min(1).max(500),
  status: z.enum(["open", "done"]),
  createdDate: isoDate,
  completedDate: isoDate.optional(),
});

export const NewVisitBody = z
  .object({
    visit: VisitInput,
    actionItems: z.array(ActionItemInput).max(20),
  })
  .refine(
    (b) => b.actionItems.every((a) => a.visitId === b.visit.id && a.repId === b.visit.repId),
    "Action items must belong to the visit being saved",
  );

/** PATCH /api/visits/:id: either archive/restore, or finalise (one way only). */
export const VisitPatchBody = z.union([
  z.object({ archived: z.boolean() }),
  z.object({ finalized: z.literal(true) }),
]);

export const ActionItemStatusBody = z.object({ status: z.enum(["open", "done"]) });
