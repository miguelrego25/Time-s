"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import { bottomNavItems } from "@/lib/mock-data";
import type { Role } from "@/lib/types";

export function MobileBottomNavBar({ role }: { role: Role }) {
  const pathname = usePathname();
  const dict = useTranslations();
  const items = bottomNavItems.filter((item) => !item.roles || item.roles.includes(role));

  return (
    <nav className="md:hidden fixed bottom-0 left-0 w-full z-50 flex justify-around items-center px-sm pb-safe pt-2 bg-surface dark:bg-inverse-surface border-t border-outline-variant dark:border-outline shadow-lg rounded-t-xl">
      {items.map((item) => {
        const isActive = item.href !== "#" && pathname === item.href;
        return (
          <Link
            key={item.labelKey}
            href={item.href}
            className={
              isActive
                ? "flex flex-col items-center justify-center bg-primary-container dark:bg-primary text-on-primary-container dark:text-on-primary rounded-xl px-3 py-1 transition-all duration-200 active:scale-90"
                : "flex flex-col items-center justify-center text-on-surface-variant dark:text-on-secondary-fixed-variant px-3 py-1 active:bg-surface-container-highest transition-all duration-200 active:scale-90 rounded-xl"
            }
          >
            <Icon name={item.icon} filled={isActive} />
            <span className="font-label-sm text-label-sm mt-1">{dict.nav[item.labelKey]}</span>
          </Link>
        );
      })}
    </nav>
  );
}
