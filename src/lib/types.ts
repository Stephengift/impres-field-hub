export type Division = "Pharma" | "Medical Devices";

export type CustomerType =
  | "Physician"
  | "Pharmacist"
  | "Hospital / Procurement"
  | "Clinic";

// The brief's three areas first, then our additions
export const CATEGORIES = [
  { key: "promotionalData",   label: "Understanding of Promotional Data", hint3: "Presents key claims accurately",          hint5: "Uses data fluently to tailor the message" },
  { key: "studyAids",         label: "Use of Physical Study Aids",        hint3: "Uses aids at appropriate points",         hint5: "Guides the customer through aids seamlessly" },
  { key: "objectionHandling", label: "Handling Customer Objections",      hint3: "Acknowledges and responds to objections", hint5: "Turns objections into evidence-based dialogue" },
  { key: "preCallPlanning",   label: "Pre-Call Planning",                 hint3: "Has a call objective",                    hint5: "Clear objectives built on account history" },
  { key: "openingEngagement", label: "Opening & Engagement",              hint3: "Builds basic rapport",                    hint5: "Earns attention quickly and holds it" },
  { key: "closing",           label: "Closing / Gaining Commitment",      hint3: "Asks for a next step",                    hint5: "Secures a specific, measurable commitment" },
  { key: "compliance",        label: "Compliance",                        hint3: "Stays within approved materials",         hint5: "Models compliant practice for peers" },
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]["key"];
export type Ratings = Record<CategoryKey, number>; // each 1–5

export const SCALE: Record<number, string> = {
  1: "Needs significant development",
  2: "Developing",
  3: "Meets expectations",
  4: "Strong",
  5: "Exemplary",
};

export interface Rep {
  id: string;
  name: string;
  division: Division;
  territory: string;
  startDate: string;   // ISO date
  avatarColor: string;
}

export interface Visit {
  id: string;
  repId: string;
  date: string;          // ISO date
  customerType: CustomerType;
  accountsVisited: string;
  ratings: Ratings;
  strengths: string;
  developmentAreas: string;
  notes: string;
  nextVisitDate: string; // ISO date
  archivedAt?: string;   // ISO date; set when archived (hidden, never deleted)
  finalizedAt?: string;  // ISO date; set when finalised (locked for good)
}

export interface ActionItem {
  id: string;
  repId: string;
  visitId: string;       // the visit that created it
  text: string;
  status: "open" | "done";
  createdDate: string;
  completedDate?: string;
}

/** Average of all category ratings, rounded to one decimal. Calculated, never stored. */
export function overallScore(visit: Pick<Visit, "ratings">): number {
  const values = CATEGORIES.map((c) => visit.ratings[c.key]);
  const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.round(avg * 10) / 10;
}
