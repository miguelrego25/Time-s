import type { EmployeeGroup, NavItem, ScheduleDay, Shift } from "./types";

/**
 * Static data lifted from the Stitch prototype (code.html).
 * Replaced by real API/database data in later phases.
 */

export const weekLabel = "Oct 21 - Oct 27";

export const stores = ["Downtown Bakery", "Westside Cafe"];

export const scheduleDays: ScheduleDay[] = [
  { label: "MON 21" },
  { label: "TUE 22" },
  { label: "WED 23", isToday: true },
  { label: "THU 24" },
  { label: "FRI 25" },
  { label: "SAT 26", isWeekend: true },
  { label: "SUN 27", isWeekend: true },
];

export const employeeGroups: EmployeeGroup[] = [
  {
    id: "bakers",
    label: "Bakers",
    accent: "tertiary",
    employees: [
      {
        id: "sarah-jenkins",
        name: "Sarah Jenkins",
        role: "Lead Baker",
        initials: "SJ",
        isOnline: true,
        assignedHours: 38,
        contractedHours: 40,
      },
      {
        id: "mike-chen",
        name: "Mike Chen",
        role: "Baker",
        initials: "MC",
        assignedHours: 42,
        contractedHours: 40,
      },
    ],
  },
  {
    id: "front-of-house",
    label: "Front of House",
    accent: "primary",
    employees: [
      {
        id: "anna-lee",
        name: "Anna Lee",
        role: "Barista",
        initials: "AL",
        assignedHours: 24,
        contractedHours: 30,
      },
    ],
  },
];

export const shifts: Shift[] = [
  // Sarah Jenkins
  { id: "s1", employeeId: "sarah-jenkins", dayIndex: 0, timeRange: "4:00 AM - 12:00 PM", label: "Prep & Bake", tone: "tertiary" },
  { id: "s2", employeeId: "sarah-jenkins", dayIndex: 1, timeRange: "4:00 AM - 12:00 PM", label: "Prep & Bake", tone: "tertiary" },
  { id: "s3", employeeId: "sarah-jenkins", dayIndex: 3, timeRange: "4:00 AM - 12:00 PM", label: "Prep & Bake", tone: "tertiary" },
  {
    id: "s4",
    employeeId: "sarah-jenkins",
    dayIndex: 4,
    timeRange: "4:00 AM - 2:00 PM",
    label: "Extended Prep",
    tone: "error",
    conflict: { type: "overlap", message: "Overlapping Shift" },
  },
  // Mike Chen
  {
    id: "s5",
    employeeId: "mike-chen",
    dayIndex: 2,
    timeRange: "10:00 AM - 8:00 PM",
    label: "Closing Bake",
    tone: "tertiary",
    conflict: { type: "overtime", message: "Overtime Warning" },
  },
  { id: "s6", employeeId: "mike-chen", dayIndex: 3, timeRange: "12:00 PM - 8:00 PM", label: "Closing Bake", tone: "tertiary" },
  { id: "s7", employeeId: "mike-chen", dayIndex: 4, timeRange: "12:00 PM - 8:00 PM", label: "Closing Bake", tone: "tertiary" },
  { id: "s8", employeeId: "mike-chen", dayIndex: 5, timeRange: "6:00 AM - 2:00 PM", label: "Weekend Rush", tone: "tertiary" },
  { id: "s9", employeeId: "mike-chen", dayIndex: 6, timeRange: "6:00 AM - 2:00 PM", label: "Weekend Rush", tone: "tertiary" },
  // Anna Lee
  { id: "s10", employeeId: "anna-lee", dayIndex: 0, timeRange: "6:30 AM - 2:30 PM", label: "Open Cafe", tone: "primary" },
  { id: "s11", employeeId: "anna-lee", dayIndex: 1, timeRange: "6:30 AM - 2:30 PM", label: "Open Cafe", tone: "primary" },
  { id: "s12", employeeId: "anna-lee", dayIndex: 2, timeRange: "6:30 AM - 2:30 PM", label: "Open Cafe", tone: "primary" },
];

export const sideNavItems: NavItem[] = [
  { label: "Dashboard", icon: "dashboard" },
  { label: "Stores", icon: "storefront" },
  { label: "Employees", icon: "group" },
  { label: "Schedules", icon: "calendar_view_week" },
  { label: "Analytics", icon: "query_stats" },
  { label: "Settings", icon: "settings" },
];

export const bottomNavItems: NavItem[] = [
  { label: "Home", icon: "home" },
  { label: "Schedule", icon: "event_note" },
  { label: "Requests", icon: "pending_actions" },
  { label: "Alerts", icon: "notifications" },
  { label: "Profile", icon: "person" },
];

/** Static "active tab" for Phase 1; becomes route-driven later. */
export const activeSideNavLabel = "Schedules";
export const activeBottomNavLabel = "Schedule";
