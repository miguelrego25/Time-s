import { SideNavBar } from "./SideNavBar";
import { MobileTopNavBar } from "./MobileTopNavBar";
import { MobileBottomNavBar } from "./MobileBottomNavBar";

/**
 * Admin console shell: persistent side navigation on desktop,
 * top header + bottom tab bar on mobile. Pages render in between.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SideNavBar />
      <MobileTopNavBar />
      {children}
      <MobileBottomNavBar />
    </>
  );
}
