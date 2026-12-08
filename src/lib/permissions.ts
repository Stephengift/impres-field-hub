/**
 * The permission matrix from docs/DESIGN.md section 3, in code.
 * Used by the API routes (which enforce it) and by the screens (which hide what you can't do),
 * so the two can never disagree.
 */

export type Role = "manager" | "rep" | "director" | "admin";

/** Who is signed in. Kept in a signed cookie; never trusted from the browser without checking. */
export interface SessionUser {
  id: string;        // users.id; for a rep this is also their rep id
  name: string;
  email: string;
  role: Role;
}

export const ROLE_LABEL: Record<Role, string> = {
  manager: "District Sales Manager",
  rep: "Sales Representative",
  director: "Regional Director",
  admin: "Administrator",
};

export type Action =
  | "createVisit"        // record a new field visit
  | "editVisit"          // edit, finalise, archive or restore a visit
  | "viewPrivateNotes"   // the manager's private notes
  | "viewTeam"           // other reps' visits and scores
  | "viewInsights"       // team insights / heatmap
  | "resetDemoData";     // demo only

const MATRIX: Record<Action, Role[]> = {
  createVisit: ["manager"],
  editVisit: ["manager"],
  viewPrivateNotes: ["manager"],
  viewTeam: ["manager", "director"],
  viewInsights: ["manager", "director"],
  resetDemoData: ["manager"],
};

export function can(user: SessionUser | null | undefined, action: Action): boolean {
  return Boolean(user && MATRIX[action].includes(user.role));
}

/**
 * Ticking an action item done: the manager for their team, or a rep for their own items.
 * (The server also checks the item really belongs to that rep.)
 */
export function canCompleteActionItem(user: SessionUser | null | undefined, itemRepId: string): boolean {
  return Boolean(user && (user.role === "manager" || (user.role === "rep" && user.id === itemRepId)));
}

/** Where each role lands after signing in. */
export function homeFor(user: SessionUser): string {
  return user.role === "rep" ? `/reps/${user.id}` : "/";
}
