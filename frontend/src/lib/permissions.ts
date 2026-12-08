import type { RoleId } from "./api";

// These personas deliberately remain switchable in the prototype; this is not user authentication.
export const ROLE_HOME: Record<RoleId, string> = {
  operator: "/workspace", depot: "/workspace", planner: "/workspace", commuter: "/workspace",
};
export const ROLE_PAGES: Record<RoleId, readonly string[]> = {
  operator: ["/workspace", "/", "/operations", "/fleet", "/safety", "/compliance", "/india", "/ticketing", "/broadcasts", "/reports", "/grievances"],
  depot: ["/workspace", "/depot", "/crew", "/compliance", "/grievances"],
  planner: ["/workspace", "/network", "/planning", "/events", "/contracts", "/reports"],
  commuter: ["/workspace", "/favourite-journeys", "/my-tickets", "/wallet", "/saved-stops", "/my-complaints", "/lost-found", "/travel-help", "/passenger", "/track"],
};
export const ROLE_DESCRIPTION: Record<RoleId, string> = {
  operator: "Live fleet, dispatch, safety incidents and revenue operations.",
  depot: "Maintenance, stores, crew allocation, leave approvals and depot readiness.",
  planner: "Timetables, demand analysis, festival resources and contract planning.",
  commuter: "Find buses, book tickets, manage passes and get journey assistance.",
};
export function canAccessPage(role: RoleId, path: string) {
  if (["/account","/settings","/login"].includes(path)) return true;
  if (path.startsWith("/track/")) return true; // Possession of a valid share token is checked by the API.
  return ROLE_PAGES[role].some((page) => path === page || (page !== "/" && path.startsWith(page + "/")));
}

export const ROLE_LABELS: Record<RoleId,string> = {operator:"CCC Operator",depot:"Depot Manager",planner:"Network Planner",commuter:"Commuter"};
