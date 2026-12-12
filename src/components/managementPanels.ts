// src/components/managementPanels.ts
//
// The management pages and the written-summary view, loaded on first need. They are drawn only for a signed-in manager (or an executive's deep answer) and carry the heavy parts of the app (the rich-text editor, the chart
// library, the upload form), so I keep them out of the search window: each is fetched the first time it is shown. The list lives here ONCE: the search window draws these components, and calls preloadManagementPanels()
// the moment a manager is about to need them (the pointer on the Admin button, the hub on screen), so the page they open is there without a wait. To add a management page, add one line in PANELS.
import { lazyComponent, whenIdle } from "@/lib/ui/lazyLoad";
import { PERF } from "@/lib/perf/switches"; // I choose there when the pages are fetched ahead

const loadPax = () => import("@/components/PaxAdminPanel");
const loadEmployee = () => import("@/components/EmployeeAdminPanel");
const loadHoliday = () => import("@/components/HolidayAdminPanel");
const loadCircular = () => import("@/components/CircularAdminPanel");
const loadAnnouncement = () => import("@/components/AnnouncementAdminPanel");
const loadAccessLog = () => import("@/components/AccessLogAdminPanel");
const loadImsAccess = () => import("@/components/ImsAccessAdminPanel");
const loadBriefing = () => import("@/components/ExecutiveBriefing");

export const PaxAdminPanel = lazyComponent(loadPax, "PaxAdminPanel", "pointer", { label: "Opening the PAX directory" });
export const EmployeeAdminPanel = lazyComponent(loadEmployee, "EmployeeAdminPanel", "pointer", { label: "Opening the employee page" });
export const HolidayAdminPanel = lazyComponent(loadHoliday, "HolidayAdminPanel", "pointer", { label: "Opening the holiday page" });
export const CircularAdminPanel = lazyComponent(loadCircular, "CircularAdminPanel", "pointer", { label: "Opening the circular page" });
export const AnnouncementAdminPanel = lazyComponent(loadAnnouncement, "AnnouncementAdminPanel", "pointer", { label: "Opening the announcement page" });
export const AccessLogAdminPanel = lazyComponent(loadAccessLog, "AccessLogAdminPanel", "pointer", { label: "Opening the contact access log" });
export const ImsAccessAdminPanel = lazyComponent(loadImsAccess, "ImsAccessAdminPanel", "pointer", { label: "Opening the IMS access page" });
export const ExecutiveBriefing = lazyComponent(loadBriefing, "ExecutiveBriefing", "pointer", { label: "Preparing the written summary" });

/** Every management page's loader; the briefing is not one, because it is for an answer, not for a manager. */
const PANELS = [loadPax, loadEmployee, loadHoliday, loadCircular, loadAnnouncement, loadAccessLog, loadImsAccess];

/** Fetches the management pages now, quietly; a second call costs nothing because the browser already has them. */
export function preloadManagementPanels(): void {
  for (const load of PANELS) void load().catch(() => undefined);
}

// I choose the moment in src/lib/perf/switches.js: "pointer" waits for preloadManagementPanels() (the pointer on the Admin button); "idle" and "now" fetch them as this file is loaded.
if (typeof window !== "undefined") {
  if (PERF.managementPanelsLoad === "now") preloadManagementPanels();
  else if (PERF.managementPanelsLoad === "idle") whenIdle(preloadManagementPanels);
}
