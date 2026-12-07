import { z } from "zod";
import { CATEGORIES, SCALE, type CategoryKey, type Ratings } from "./types";

/** What the New Visit form sends to /api/coach. */
export interface CoachRequest {
  repName: string;
  division: string;
  customerType?: string;
  ratings: Partial<Ratings>;
  previousRatings?: Partial<Ratings>;
  strengths?: string;
  developmentAreas?: string;
  notes?: string;
  openActionItems?: string[];
}

/** The shape Claude must return (enforced with structured outputs). */
export const CoachPlanSchema = z.object({
  summary: z.string().describe("One or two sentences: the coaching focus for this rep, based on the ratings and notes."),
  actions: z
    .array(z.string())
    .describe("Two or three specific, measurable action items the rep can complete before the next field visit."),
  followUpMessage: z
    .string()
    .describe("A short, warm, professional follow-up message from the manager to the rep (under 120 words)."),
});

export type CoachPlan = z.infer<typeof CoachPlanSchema>;

export interface CoachResponse extends CoachPlan {
  source: "claude" | "fallback";
}

// ---------- Rule-based fallback (no API key, network error, or refusal) ----------

const ACTION_LIBRARY: Record<CategoryKey, string[]> = {
  promotionalData: [
    "Review the key study endpoints and practise presenting them in under 60 seconds",
    "Prepare answers to the 3 most common clinical questions about the product",
  ],
  studyAids: [
    "Walk through the full detail aid sequence on the next 5 calls",
    "Practise a hands-on demo where the customer handles the study aid",
  ],
  objectionHandling: [
    "Role-play the top 3 customer objections using acknowledge, clarify, respond",
    "Prepare an evidence-based answer for the most frequent coverage or cost objection",
  ],
  preCallPlanning: [
    "Write a clear call objective before every call this cycle",
    "Review account history and notes before each visit",
  ],
  openingEngagement: [
    "Open each call with a customer-focused question about their patients",
    "Prepare two tailored openers for your top 5 accounts",
  ],
  closing: [
    "Ask for one specific, measurable commitment at the end of every call",
    "Script two closing asks, e.g. \"try it with your next 3 new patients\"",
  ],
  compliance: [
    "Review the approved claims list before each call",
    "Complete the on-label promotion refresher module",
  ],
};

export function fallbackPlan(req: CoachRequest): CoachResponse {
  const rated = CATEGORIES.filter((c) => req.ratings[c.key] !== undefined);
  const sorted = [...rated].sort((a, b) => (req.ratings[a.key] ?? 5) - (req.ratings[b.key] ?? 5));
  // Focus areas: up to two skills rated 3 or below; if none, the single lowest skill.
  const below = sorted.filter((c) => (req.ratings[c.key] ?? 5) <= 3).slice(0, 2);
  const weakest = below.length ? below : sorted.slice(0, 1);
  const strongest = [...rated].sort((a, b) => (req.ratings[b.key] ?? 0) - (req.ratings[a.key] ?? 0))[0];

  const improved = rated.filter(
    (c) => req.previousRatings?.[c.key] !== undefined && (req.ratings[c.key] ?? 0) > (req.previousRatings[c.key] ?? 0),
  );

  const actions = weakest.map((c) => ACTION_LIBRARY[c.key][0]);
  if (weakest[0]) actions.push(ACTION_LIBRARY[weakest[0].key][1]);

  const first = req.repName.split(" ")[0];
  const focus = joinList(weakest.map((c) => c.label.toLowerCase()));
  const summary = weakest.length
    ? `Focus coaching on ${focus} (rated ${weakest.map((c) => req.ratings[c.key]).join(" and ")}).${
        strongest ? ` Build on ${strongest.label.toLowerCase()} (${SCALE[req.ratings[strongest.key] ?? 3].toLowerCase()}).` : ""
      }`
    : "Rate the categories to get a coaching plan.";

  const praise = improved.length
    ? `I saw real progress in ${joinList(improved.map((c) => c.label.toLowerCase()))} since our last visit.`
    : strongest
      ? `Your ${strongest.label.toLowerCase()} stood out today.`
      : "";

  const followUpMessage = `Hi ${first},

Thanks for today's field visit. ${praise} Before our next visit, let's focus on ${focus || "the areas we discussed"}:
${actions.map((a) => `• ${a}`).join("\n")}

Let me know if you'd like to role-play any of these beforehand. Great work, keep it up!`;

  return { summary, actions: Array.from(new Set(actions)).slice(0, 3), followUpMessage, source: "fallback" };
}

/** "a", "a and b", "a, b and c" */
function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Plain-text description of the visit for the model prompt. */
export function describeVisit(req: CoachRequest): string {
  const lines = CATEGORIES.filter((c) => req.ratings[c.key] !== undefined).map((c) => {
    const now = req.ratings[c.key]!;
    const before = req.previousRatings?.[c.key];
    return `- ${c.label}: ${now}/5 (${SCALE[now]})${before !== undefined ? `, previous visit ${before}/5` : ""}`;
  });
  return [
    `Representative: ${req.repName} (${req.division})`,
    req.customerType ? `Customer type on this visit: ${req.customerType}` : "",
    "",
    "Ratings (1 = needs significant development, 3 = meets expectations, 5 = exemplary):",
    ...lines,
    "",
    `Strengths observed: ${req.strengths || "(none recorded)"}`,
    `Areas for development: ${req.developmentAreas || "(none recorded)"}`,
    `Manager notes: ${req.notes || "(none recorded)"}`,
    `Open action items from previous visits: ${req.openActionItems?.length ? req.openActionItems.join("; ") : "(none)"}`,
  ]
    .filter((l) => l !== null)
    .join("\n");
}
