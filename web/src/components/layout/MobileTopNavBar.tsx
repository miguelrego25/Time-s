import Link from "next/link";
import { UserButton } from "@clerk/nextjs";

import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { Icon } from "@/components/ui/Icon";
import { getT } from "@/lib/i18n/server";
import type { Role } from "@/lib/types";

export async function MobileTopNavBar({ role }: { role: Role }) {
  const { dict } = await getT();
  const canConfigure = role === "ADMIN" || role === "MANAGER";
  return (
    <header className="md:hidden flex justify-between items-center px-lg py-md w-full sticky top-0 z-50 bg-surface/80 dark:bg-inverse-surface/80 backdrop-blur-md border-b border-outline-variant dark:border-outline">
      <h1 className="font-headline-sm text-headline-sm font-black text-primary dark:text-inverse-primary truncate">
        {dict.appShell.topBrand}
      </h1>
      <div className="flex items-center gap-sm">
        <LanguageSwitcher compact />
        {canConfigure && (
          <Link
            href="/settings"
            aria-label={dict.appShell.settingsAria}
            className="text-on-surface-variant hover:text-primary transition-colors focus-within:ring-2 focus-within:ring-primary/20 rounded-full p-1"
          >
            <Icon name="settings" />
          </Link>
        )}
        <button className="text-on-surface-variant hover:text-primary transition-colors focus-within:ring-2 focus-within:ring-primary/20 rounded-full p-1">
          <Icon name="notifications" />
        </button>
        <UserButton />
      </div>
    </header>
  );
}
