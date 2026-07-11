import { Icon } from "@/components/ui/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { activeSideNavLabel, sideNavItems } from "@/lib/mock-data";

export function SideNavBar() {
  return (
    <nav className="hidden md:flex flex-col h-screen sticky top-0 py-lg bg-surface dark:bg-inverse-surface border-r border-outline-variant dark:border-outline left-0 w-64 flex-shrink-0 z-40 relative">
      <div className="px-md mb-xl">
        <h1 className="font-headline-md text-headline-md font-bold text-primary dark:text-inverse-primary truncate">
          Artisan Bakeworks
        </h1>
        <p className="font-label-md text-label-md text-on-surface-variant mt-1">
          Admin Console
        </p>
      </div>
      <ul className="flex flex-col gap-sm px-sm flex-grow overflow-y-auto">
        {sideNavItems.map((item) => {
          const isActive = item.label === activeSideNavLabel;
          return (
            <li key={item.label}>
              <a
                href="#"
                className={
                  isActive
                    ? "flex items-center gap-md px-md py-sm rounded-lg text-primary dark:text-inverse-primary font-bold border-r-4 border-primary dark:border-inverse-primary bg-primary-container/10 scale-98 active:scale-95 transition-transform"
                    : "flex items-center gap-md px-md py-sm rounded-lg text-on-surface-variant dark:text-on-secondary-fixed-variant hover:bg-surface-container-high dark:hover:bg-on-secondary-fixed-variant transition-colors scale-98 active:scale-95 transition-transform group"
                }
              >
                <Icon name={item.icon} filled={isActive} className="text-[20px]" />
                <span className="font-label-md text-label-md">{item.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
      <div className="px-md mt-auto pt-lg border-t border-outline-variant/30">
        <button className="w-full flex items-center justify-center gap-sm bg-primary text-on-primary font-label-md text-label-md py-2 px-4 rounded-lg shadow-sm hover:opacity-90 transition-opacity scale-98 active:scale-95">
          <Icon name="add" className="text-[18px]" />
          New Shift
        </button>
        <div className="mt-md flex items-center gap-sm">
          <Avatar initials="M" size="sm" />
          <div className="flex flex-col">
            <span className="font-label-md text-label-md font-semibold text-on-surface truncate">
              Manager
            </span>
          </div>
        </div>
      </div>
    </nav>
  );
}
