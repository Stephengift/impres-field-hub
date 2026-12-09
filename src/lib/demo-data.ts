import { addDays, format, parseISO } from "date-fns";
import type { ActionItem, CustomerType, Ratings, Rep, Visit } from "./types";

/**
 * Demo data for the IMPRES Field Performance Hub.
 * "Today" in the demo is early December 2026. Each rep has a storyline:
 *  - Sarah Chen: OVERDUE; objection handling improving 2 → 3 → 4 (main demo story)
 *  - Marcus Thompson: top performer
 *  - Priya Sharma: new hire, steep improvement
 *  - David Okafor: DECLINING (planning & closing)
 *  - Émilie Tremblay: DUE SOON
 *  - James MacLeod: steady, weak on study aids
 *  - Aisha Rahman: improving
 *  - Ryan Kowalski: visited last week, mixed scores
 * Team-wide gap: Closing / Gaining Commitment (~2.8 average) → team training insight.
 */

/** A demo rep plus their sign-in email (the email lives in the users table, not in the app's Rep type). */
export type DemoRep = Rep & { email: string };

export const reps: DemoRep[] = [
  { id: "rep-sarah",  email: "sarah@impres.demo",  name: "Sarah Chen",      division: "Pharma",          territory: "Ottawa East",     startDate: "2023-03-06", avatarColor: "#2563eb" },
  { id: "rep-marcus", email: "marcus@impres.demo", name: "Marcus Thompson", division: "Pharma",          territory: "GTA North",       startDate: "2019-09-03", avatarColor: "#059669" },
  { id: "rep-priya",  email: "priya@impres.demo",  name: "Priya Sharma",    division: "Pharma",          territory: "Toronto Central", startDate: "2026-05-04", avatarColor: "#d97706" },
  { id: "rep-david",  email: "david@impres.demo",  name: "David Okafor",    division: "Pharma",          territory: "Ottawa West",     startDate: "2017-01-16", avatarColor: "#dc2626" },
  { id: "rep-emilie", email: "emilie@impres.demo", name: "Émilie Tremblay", division: "Pharma",          territory: "Montréal South",  startDate: "2021-02-01", avatarColor: "#7c3aed" },
  { id: "rep-james",  email: "james@impres.demo",  name: "James MacLeod",   division: "Medical Devices", territory: "Halifax",         startDate: "2020-06-15", avatarColor: "#0891b2" },
  { id: "rep-aisha",  email: "aisha@impres.demo",  name: "Aisha Rahman",    division: "Medical Devices", territory: "Calgary",         startDate: "2022-08-08", avatarColor: "#db2777" },
  { id: "rep-ryan",   email: "ryan@impres.demo",   name: "Ryan Kowalski",   division: "Medical Devices", territory: "Winnipeg",        startDate: "2024-01-08", avatarColor: "#4f46e5" },
];

/** Ratings in CATEGORIES order: [promotionalData, studyAids, objectionHandling, preCallPlanning, openingEngagement, closing, compliance] */
type R = [number, number, number, number, number, number, number];

interface VisitSpec {
  date: string;
  customerType: CustomerType;
  accounts: string;
  ratings: R;
  strengths: string;
  developmentAreas: string;
  notes: string;
  actions: string[];
}

const NEXT_VISIT_DAYS = 35; // 5 weeks: middle of the 4–6 week cadence
const LAST_FINALISED_DATE = "2026-11-13";

// ---------- Sign-in accounts (testing only: everyone shares one password) ----------

export const DEMO_PASSWORD = "Impres2026";

export const DEMO_MANAGER = { id: "mgr-alex", name: "Alex Morgan", email: "alex@impres.demo" } as const;
//export const DEMO_MANAGER = { id: "mgr-alex", name: "Alex Morgan", email: "alex@impres.demo" } as const;
export const DEMO_DIRECTOR = { id: "dir-jordan", name: "Jordan Lee", email: "jordan@impres.demo" } as const;

const specs: Record<string, VisitSpec[]> = {
  "rep-sarah": [
    { date: "2026-06-03", customerType: "Physician", accounts: "Dr. Anika Patel – Riverside Family Health", ratings: [3, 3, 2, 3, 3, 2, 4],
      strengths: "Warm rapport with front-office staff. Knows the formulary listing well.",
      developmentAreas: "Froze when Dr. Patel raised the competitor's once-daily dosing.",
      notes: "Good call structure overall. Objection handling is the clear priority.",
      actions: ["Role-play the top 3 competitor objections before next visit", "Review the head-to-head study summary"] },
    { date: "2026-07-08", customerType: "Pharmacist", accounts: "Beechwood Community Pharmacy", ratings: [3, 3, 2, 4, 3, 2, 4],
      strengths: "Much better pre-call plan, with a clear objective for each stop.",
      developmentAreas: "Still deflects coverage objections instead of addressing them.",
      notes: "Pharmacist asked about ODB coverage. Sarah promised to follow up rather than answering on the spot.",
      actions: ["Prepare a one-line answer on ODB coverage status", "Practise acknowledge–clarify–respond on coverage objections"] },
    { date: "2026-08-12", customerType: "Physician", accounts: "Dr. Marc Lévesque – Orléans Medical Centre", ratings: [4, 3, 2, 4, 4, 2, 4],
      strengths: "Presented the efficacy data confidently and accurately.",
      developmentAreas: "Tolerability objection went unanswered. No close attempted.",
      notes: "Strong data delivery. Objections and closing remain the gap.",
      actions: ["Use the tolerability page of the detail aid when side effects come up", "Ask for one specific commitment on every call"] },
    { date: "2026-09-14", customerType: "Physician", accounts: "Dr. Grace Owusu – Blackburn Hamlet Clinic", ratings: [4, 4, 3, 4, 4, 3, 5],
      strengths: "Handled \"my patients are stable on the competitor\" calmly, using the switch-study data.",
      developmentAreas: "Close was soft (\"think about it\") rather than a specific ask.",
      notes: "Visible progress on objections. The role-play practice is paying off.",
      actions: ["Script two specific closing asks (e.g. \"try it in your next 3 new patients\")"] },
    { date: "2026-10-12", customerType: "Clinic", accounts: "Vanier Community Health Centre", ratings: [4, 4, 4, 5, 4, 3, 5],
      strengths: "Excellent objection handling: turned a cost concern into a coverage conversation.",
      developmentAreas: "Closing is still tentative with the clinic manager.",
      notes: "Best visit yet. Objection handling has gone from 2 to 4 in three visits.",
      actions: ["Secure a lunch-and-learn date with Vanier CHC", "Share objection-handling approach at the next team meeting"] },
  ],

  "rep-marcus": [
    { date: "2026-06-22", customerType: "Physician", accounts: "Dr. Samuel Kim – Richmond Hill Medical Arts", ratings: [5, 4, 4, 5, 5, 4, 5],
      strengths: "Commands the data and tailors the message to the physician's patient mix.",
      developmentAreas: "Rushed through the detail aid and skipped the dosing page.",
      notes: "Consistently strong. Coaching focus is polish, not fundamentals.",
      actions: ["Walk through the full detail aid sequence on the next 5 calls"] },
    { date: "2026-07-27", customerType: "Pharmacist", accounts: "Major Mackenzie Pharmacy", ratings: [5, 5, 4, 4, 5, 4, 5],
      strengths: "Detail aid use much improved. The pharmacist kept the leave-behind.",
      developmentAreas: "Light pre-call planning for this stop.",
      notes: "Pharmacy calls get less preparation than physician calls.",
      actions: ["Update account notes before every pharmacy call"] },
    { date: "2026-08-31", customerType: "Physician", accounts: "Dr. Leah Goldberg – Vaughan Family Practice", ratings: [5, 5, 5, 5, 4, 4, 5],
      strengths: "Handled a formulary objection with exactly the right data point.",
      developmentAreas: "Could open with a more customer-focused question.",
      notes: "Ready to mentor newer reps.",
      actions: ["Mentor Priya Sharma on objection handling (2 ride-alongs)"] },
    { date: "2026-10-05", customerType: "Physician", accounts: "Dr. Ahmed Hassan – Newmarket Health Centre", ratings: [5, 4, 5, 5, 5, 4, 5],
      strengths: "Excellent opening; the physician gave him twice the usual time.",
      developmentAreas: "Commitment asked for, but not tied to a number.",
      notes: "Discussed piloting the patient-starter program.",
      actions: ["Pilot the patient-starter program with two clinics"] },
    { date: "2026-11-17", customerType: "Clinic", accounts: "Aurora Family Health Team", ratings: [5, 5, 5, 5, 5, 4, 5],
      strengths: "Ran an excellent team call with physicians and nurses together.",
      developmentAreas: "Closing is strong but could be more specific on volume.",
      notes: "Patient-starter pilot is running at both clinics.",
      actions: ["Set a measurable commitment target per key account", "Present the patient-starter pilot results at the regional meeting"] },
  ],

  "rep-priya": [
    { date: "2026-06-09", customerType: "Physician", accounts: "Dr. Olivia Grant – Annex Family Medicine", ratings: [2, 2, 2, 2, 3, 2, 3],
      strengths: "Friendly, confident opener. Clearly enthusiastic about the product.",
      developmentAreas: "Unsure of the key study endpoints. Read from the detail aid rather than using it.",
      notes: "Five weeks in. Normal starting point for a new hire.",
      actions: ["Complete the product data module and quiz", "Shadow Marcus Thompson for one day"] },
    { date: "2026-07-14", customerType: "Pharmacist", accounts: "College Street Pharmacy", ratings: [2, 3, 2, 3, 3, 2, 4],
      strengths: "Better use of the detail aid. Pointed to the right charts.",
      developmentAreas: "Still unsure of the data when asked follow-up questions.",
      notes: "Product module completed. Confidence growing.",
      actions: ["Prepare answers to the 5 most common clinical questions"] },
    { date: "2026-08-18", customerType: "Physician", accounts: "Dr. Benjamin Wu – Toronto Western FHT", ratings: [3, 3, 3, 3, 4, 2, 4],
      strengths: "Presented the efficacy data accurately without notes.",
      developmentAreas: "Ends the call without asking for any commitment.",
      notes: "Big step up from June.",
      actions: ["Ask for a specific next step on every call"] },
    { date: "2026-09-22", customerType: "Physician", accounts: "Dr. Fatima Noor – Regent Park CHC", ratings: [3, 4, 3, 4, 4, 3, 4],
      strengths: "Planned the call around the physician's patient population.",
      developmentAreas: "Objection handling still scripted. Needs to listen before answering.",
      notes: "Ride-alongs with Marcus have helped.",
      actions: ["Practise clarifying questions before responding to objections"] },
    { date: "2026-10-27", customerType: "Clinic", accounts: "Liberty Village Medical Clinic", ratings: [4, 4, 3, 4, 4, 3, 5],
      strengths: "Fluent with the data. Compliance is excellent.",
      developmentAreas: "Close is present but generic.",
      notes: "On track to be fully independent by year end.",
      actions: ["Write account plans for top 10 accounts"] },
    { date: "2026-11-24", customerType: "Physician", accounts: "Dr. Daniel Rossi – St. Lawrence Medical", ratings: [4, 4, 4, 4, 4, 3, 5],
      strengths: "Handled a cost objection well, using coverage information.",
      developmentAreas: "Closing still the weakest area.",
      notes: "Remarkable progress in six months: overall score up from about 2.3 to 4.0.",
      actions: ["Join the team closing workshop", "Set a commitment goal for each top-10 account"] },
  ],

  "rep-david": [
    { date: "2026-06-10", customerType: "Physician", accounts: "Dr. Helen Park – Kanata Family Physicians", ratings: [4, 4, 4, 4, 4, 4, 4],
      strengths: "Experienced, well-respected by long-standing customers.",
      developmentAreas: "Could refresh his message with the newer study data.",
      notes: "Solid, reliable visit.",
      actions: ["Review the updated study data deck"] },
    { date: "2026-07-15", customerType: "Pharmacist", accounts: "Westboro Village Pharmacy", ratings: [4, 4, 4, 4, 4, 3, 4],
      strengths: "Strong relationships. Pharmacist greeted him by name.",
      developmentAreas: "Didn't ask for a commitment.",
      notes: "Mentioned the territory expansion is adding a lot of driving.",
      actions: ["Map a new call route for the expanded territory"] },
    { date: "2026-08-19", customerType: "Physician", accounts: "Dr. Robert Singh – Barrhaven Medical Centre", ratings: [4, 3, 4, 3, 4, 3, 4],
      strengths: "Good rapport and accurate data.",
      developmentAreas: "Arrived without a clear call objective. Detail aid barely used.",
      notes: "Signs of workload strain since the territory change.",
      actions: ["Write a call objective before each call", "Bring the detail aid into every physician call"] },
    { date: "2026-09-23", customerType: "Clinic", accounts: "Stittsville Health Clinic", ratings: [4, 3, 3, 3, 4, 2, 4],
      strengths: "Still strong on product knowledge.",
      developmentAreas: "Planning and closing both slipping. Objection on pricing not addressed.",
      notes: "Discussed workload openly. Agreed to review territory priorities.",
      actions: ["Prioritize top 20 accounts in the expanded territory"] },
    { date: "2026-11-13", customerType: "Physician", accounts: "Dr. Karen Mills – Nepean Family Health", ratings: [4, 3, 3, 2, 3, 2, 4],
      strengths: "Product knowledge remains a strength.",
      developmentAreas: "No pre-call plan; no close. Visit was 7 weeks after the last one.",
      notes: "Downward trend for 4 visits. Needs a structured development plan.",
      actions: ["Agree a 60-day development plan focused on planning and closing", "Weekly 15-minute check-in with manager"] },
  ],

  "rep-emilie": [
    { date: "2026-06-01", customerType: "Physician", accounts: "Dr. Julien Gagnon – Clinique Longueuil", ratings: [4, 4, 3, 4, 4, 3, 5],
      strengths: "Exemplary compliance. Uses only approved materials and claims.",
      developmentAreas: "Accepts the first objection rather than exploring it.",
      notes: "Bilingual calls handled seamlessly.",
      actions: ["Practise one clarifying question per objection"] },
    { date: "2026-07-06", customerType: "Pharmacist", accounts: "Pharmacie Brossard Centre", ratings: [4, 4, 3, 4, 4, 3, 5],
      strengths: "Very clear use of the study aid with the pharmacist.",
      developmentAreas: "Close was vague.",
      notes: "Steady performance.",
      actions: ["Prepare two specific closing questions"] },
    { date: "2026-08-10", customerType: "Physician", accounts: "Dr. Isabelle Roy – Saint-Lambert Medical", ratings: [4, 4, 4, 4, 5, 3, 5],
      strengths: "Excellent opening; asked about the physician's recent patient cases.",
      developmentAreas: "Closing remains the development area.",
      notes: "Objection handling improved.",
      actions: ["Ask for a trial commitment on new patients"] },
    { date: "2026-09-21", customerType: "Clinic", accounts: "GMF Boucherville", ratings: [4, 4, 4, 4, 4, 3, 5],
      strengths: "Handled a group of three physicians well.",
      developmentAreas: "Could tailor the data to each physician's specialty.",
      notes: "Reliable and compliant.",
      actions: ["Prepare specialty-specific data points for group calls"] },
    { date: "2026-11-02", customerType: "Physician", accounts: "Dr. Mathieu Côté – Clinique La Prairie", ratings: [4, 4, 4, 4, 4, 4, 5],
      strengths: "First visit with a confident, specific close.",
      developmentAreas: "Keep the closing momentum.",
      notes: "Compliance continues to be a model for the team.",
      actions: ["Lead the compliance refresher at the next team meeting"] },
  ],

  "rep-james": [
    { date: "2026-06-17", customerType: "Hospital / Procurement", accounts: "QEII Health Sciences Centre – Procurement", ratings: [3, 2, 3, 3, 3, 3, 4],
      strengths: "Understands hospital purchasing process well.",
      developmentAreas: "Didn't bring the device demo kit or the clinical summary.",
      notes: "Procurement asked about total cost of ownership.",
      actions: ["Bring the demo kit and clinical summary to every hospital call"] },
    { date: "2026-07-22", customerType: "Physician", accounts: "Dr. Neil Fraser – Orthopaedic Surgery, Halifax Infirmary", ratings: [3, 2, 3, 3, 4, 3, 4],
      strengths: "Good rapport with the surgeon.",
      developmentAreas: "Showed the demo kit but didn't let the surgeon handle it.",
      notes: "Surgeon was interested in the new instrumentation.",
      actions: ["Practise hands-on demo flow with the kit"] },
    { date: "2026-08-26", customerType: "Hospital / Procurement", accounts: "Dartmouth General – OR Nursing & Procurement", ratings: [3, 2, 3, 4, 3, 3, 4],
      strengths: "Well-prepared on contract terms.",
      developmentAreas: "Training materials for OR staff were out of date.",
      notes: "Staff raised retraining time as an objection.",
      actions: ["Order updated OR staff training materials"] },
    { date: "2026-10-07", customerType: "Physician", accounts: "Dr. Claire Murphy – General Surgery, QEII", ratings: [3, 3, 3, 3, 3, 3, 4],
      strengths: "Better use of the demo kit.",
      developmentAreas: "Still talks over the clinical summary rather than walking through it.",
      notes: "Steady, average visit.",
      actions: ["Walk through the clinical summary page by page with one surgeon"] },
    { date: "2026-11-19", customerType: "Hospital / Procurement", accounts: "IWK Health – Value Analysis Committee", ratings: [3, 2, 3, 3, 3, 3, 4],
      strengths: "Clear on pricing and contract structure.",
      developmentAreas: "Study aids again underused in front of the committee.",
      notes: "Study aids have stayed at 2–3 for six months. Needs focused coaching.",
      actions: ["Rehearse the value analysis presentation with the study aids", "Ride-along with Aisha Rahman to see her demo approach"] },
  ],

  "rep-aisha": [
    { date: "2026-06-24", customerType: "Hospital / Procurement", accounts: "Foothills Medical Centre – Procurement", ratings: [3, 3, 3, 3, 3, 2, 4],
      strengths: "Professional and well-organized.",
      developmentAreas: "Struggled with the \"locked into a vendor contract\" objection.",
      notes: "Good foundation to build on.",
      actions: ["Prepare a response for vendor-contract objections"] },
    { date: "2026-07-29", customerType: "Physician", accounts: "Dr. Raj Mehta – Cardiology, Peter Lougheed Centre", ratings: [3, 4, 3, 3, 4, 2, 4],
      strengths: "Excellent hands-on demo; the cardiologist handled the device.",
      developmentAreas: "No close after a very positive demo.",
      notes: "Demo skills are a strength.",
      actions: ["Ask for a product evaluation after every positive demo"] },
    { date: "2026-09-02", customerType: "Clinic", accounts: "South Calgary Day Surgery", ratings: [4, 4, 3, 4, 4, 3, 4],
      strengths: "Clear clinical data presentation.",
      developmentAreas: "Could address the retraining objection more directly.",
      notes: "Asked for an evaluation: first time.",
      actions: ["Prepare a staff training plan to counter retraining objections"] },
    { date: "2026-10-14", customerType: "Hospital / Procurement", accounts: "Rockyview General – OR Nursing", ratings: [4, 5, 4, 4, 4, 3, 5],
      strengths: "Training plan won over the OR nurses.",
      developmentAreas: "Close was good but not time-bound.",
      notes: "Strong progress. Evaluation approved at South Calgary.",
      actions: ["Add a date to every commitment"] },
    { date: "2026-11-26", customerType: "Physician", accounts: "Dr. Sophie Laurent – Vascular Surgery, Foothills", ratings: [4, 5, 4, 4, 4, 3, 5],
      strengths: "Best-in-team demo. Handled a contract objection with a pilot proposal.",
      developmentAreas: "Closing still the area with the most upside.",
      notes: "Could share demo approach with James MacLeod.",
      actions: ["Host James MacLeod for a demo ride-along", "Book follow-up with Dr. Laurent's team"] },
  ],

  "rep-ryan": [
    { date: "2026-07-02", customerType: "Physician", accounts: "Dr. Tom Bergen – Orthopaedics, Health Sciences Centre", ratings: [4, 2, 3, 3, 4, 2, 3],
      strengths: "Strong product knowledge and energy.",
      developmentAreas: "Mentioned an unapproved use when the surgeon asked. Must stay on-label.",
      notes: "Discussed compliance expectations directly.",
      actions: ["Complete the on-label promotion refresher module"] },
    { date: "2026-08-13", customerType: "Hospital / Procurement", accounts: "St. Boniface Hospital – Procurement", ratings: [3, 3, 4, 3, 4, 3, 4],
      strengths: "Handled pricing objections well.",
      developmentAreas: "Clinical data less sharp in a procurement setting.",
      notes: "Compliance improved after the refresher.",
      actions: ["Prepare a one-page clinical summary for procurement"] },
    { date: "2026-09-24", customerType: "Clinic", accounts: "Pan Am Clinic", ratings: [4, 3, 2, 4, 3, 2, 4],
      strengths: "Well-planned call with clear objectives.",
      developmentAreas: "Got defensive when the clinic raised a competitor's lower price.",
      notes: "Inconsistent: strong one month, weaker the next.",
      actions: ["Role-play competitor price objections"] },
    { date: "2026-10-29", customerType: "Physician", accounts: "Dr. Emma Lavoie – Grace Hospital", ratings: [3, 4, 3, 3, 4, 3, 3],
      strengths: "Good demo kit use.",
      developmentAreas: "Promotional claims drifted beyond the approved summary.",
      notes: "Compliance needs monitoring.",
      actions: ["Review approved claims list before each call"] },
    { date: "2026-12-01", customerType: "Hospital / Procurement", accounts: "Concordia Hospital – Value Analysis", ratings: [4, 3, 4, 3, 4, 2, 4],
      strengths: "Handled a competitor objection calmly with data.",
      developmentAreas: "No clear ask at the end of the committee presentation.",
      notes: "Mixed results continue. Consistency is the theme.",
      actions: ["Script the close for committee presentations", "Join the team closing workshop"] },
  ],
};

const iso = (d: Date) => format(d, "yyyy-MM-dd");

function toRatings(r: R): Ratings {
  const [promotionalData, studyAids, objectionHandling, preCallPlanning, openingEngagement, closing, compliance] = r;
  return { promotionalData, studyAids, objectionHandling, preCallPlanning, openingEngagement, closing, compliance };
}

function build() {
  const visits: Visit[] = [];
  const actionItems: ActionItem[] = [];

  for (const [repId, repSpecs] of Object.entries(specs)) {
    repSpecs.forEach((s, i) => {
      const visitId = `v-${repId.replace("rep-", "")}-${i + 1}`;
      const nextSpec = repSpecs[i + 1];

      visits.push({
        id: visitId,
        repId,
        date: s.date,
        customerType: s.customerType,
        accountsVisited: s.accounts,
        ratings: toRatings(s.ratings),
        strengths: s.strengths,
        developmentAreas: s.developmentAreas,
        notes: s.notes,
        nextVisitDate: iso(addDays(parseISO(s.date), NEXT_VISIT_DAYS)),
        // Visits are reviewed with the rep and locked two days later. The most recent ones
        // (after mid-November) are still drafts, so Edit and Finalise can be shown in the demo.
        ...(nextSpec || s.date <= LAST_FINALISED_DATE ? { finalizedAt: iso(addDays(parseISO(s.date), 2)) } : {}),
      });

      // Action items from earlier visits were reviewed (done) at the next visit;
      // the latest visit's items are still open.
      s.actions.forEach((text, j) => {
        actionItems.push({
          id: `a-${visitId}-${j + 1}`,
          repId,
          visitId,
          text,
          status: nextSpec ? "done" : "open",
          createdDate: s.date,
          ...(nextSpec ? { completedDate: nextSpec.date } : {}),
        });
      });
    });
  }

  return { visits, actionItems };
}

const built = build();
export const visits: Visit[] = built.visits;
export const actionItems: ActionItem[] = built.actionItems;
