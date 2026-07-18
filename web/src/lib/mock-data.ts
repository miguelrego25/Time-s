import type { EmployeeGroup, NavItem, ScheduleDay } from "./types";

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

// href "#" marks a section with no page built yet (inert link); the active
// tab is derived from the route via usePathname() in the nav components.
// `roles` narrows visibility (Phase 5.3): the admin-console placeholders and
// Settings are hidden from employees, whose relevant surfaces are the
// published schedule and their own availability.
export const sideNavItems: NavItem[] = [
  { labelKey: "dashboard", icon: "dashboard", href: "#", roles: ["ADMIN", "MANAGER"] },
  { labelKey: "stores", icon: "storefront", href: "/stores", roles: ["ADMIN"] },
  { labelKey: "employees", icon: "group", href: "/employees", roles: ["ADMIN", "MANAGER"] },
  { labelKey: "onboarding", icon: "person_add", href: "/onboarding", roles: ["ADMIN", "HR"] },
  { labelKey: "schedules", icon: "calendar_view_week", href: "/" },
  { labelKey: "hoursBank", icon: "work_history", href: "/hours" },
  { labelKey: "availability", icon: "event_available", href: "/availability" },
  { labelKey: "vacation", icon: "beach_access", href: "/vacation" },
  { labelKey: "analytics", icon: "query_stats", href: "#", roles: ["ADMIN", "MANAGER"] },
  { labelKey: "settings", icon: "settings", href: "/settings", roles: ["ADMIN", "MANAGER"] },
];

export const bottomNavItems: NavItem[] = [
  { labelKey: "home", icon: "home", href: "#" },
  { labelKey: "schedules", icon: "event_note", href: "/" },
  { labelKey: "hoursBank", icon: "work_history", href: "/hours" },
  { labelKey: "availability", icon: "event_available", href: "/availability" },
  { labelKey: "vacation", icon: "beach_access", href: "/vacation" },
  { labelKey: "alerts", icon: "notifications", href: "#" },
];
