import { Icon } from "@/components/ui/Icon";
import { Avatar } from "@/components/ui/Avatar";

export function MobileTopNavBar() {
  return (
    <header className="md:hidden flex justify-between items-center px-lg py-md w-full sticky top-0 z-50 bg-surface/80 dark:bg-inverse-surface/80 backdrop-blur-md border-b border-outline-variant dark:border-outline">
      <h1 className="font-headline-sm text-headline-sm font-black text-primary dark:text-inverse-primary truncate">
        Artisan Workforce
      </h1>
      <div className="flex items-center gap-md">
        <button className="text-on-surface-variant hover:text-primary transition-colors focus-within:ring-2 focus-within:ring-primary/20 rounded-full p-1">
          <Icon name="notifications" />
        </button>
        <Avatar initials="M" size="sm" />
      </div>
    </header>
  );
}
