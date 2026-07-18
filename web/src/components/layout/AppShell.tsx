import type { Role } from "@/lib/types";
import { SideNavBar } from "./SideNavBar";
import { MobileTopNavBar } from "./MobileTopNavBar";
import { MobileBottomNavBar } from "./MobileBottomNavBar";

/**
 * Admin console shell: persistent side navigation on desktop,
 * top header + bottom tab bar on mobile. Pages render in between.
 * `role` drives which nav items are shown (Phase 5.3).
 */
export function AppShell({ role, children }: { role: Role; children: React.ReactNode }) {
  return (
    <>
      <SideNavBar role={role} />
      <MobileTopNavBar role={role} />
      {children}
      <MobileBottomNavBar role={role} />
    </>
  );
}
