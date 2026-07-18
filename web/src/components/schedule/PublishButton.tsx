"use client";

import { useEffect, useRef } from "react";
import { useActionState } from "react";
import { toast } from "sonner";

import { publishSchedule, type PublishState } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";

interface PublishButtonProps {
  storeId: string;
  weekParam: string;
  isPublished: boolean;
}

/**
 * Publishes the visible week and surfaces the result (including how many
 * employees were notified, Phase 6.1) as a toast. Progressive-enhancement
 * friendly: the bound <form> still submits without JS — it just won't toast.
 */
export function PublishButton({ storeId, weekParam, isPublished }: PublishButtonProps) {
  const dict = useTranslations();
  const [state, formAction, isPending] = useActionState<PublishState | null, FormData>(
    publishSchedule,
    null,
  );

  // Toast once per completed submission (state gets a fresh object each time).
  const lastShown = useRef<PublishState | null>(null);
  useEffect(() => {
    if (!state || state === lastShown.current) return;
    lastShown.current = state;
    if (state.ok) toast.success(state.message);
    else toast.error(state.message);
  }, [state]);

  return (
    <form action={formAction}>
      <input type="hidden" name="storeId" value={storeId} />
      <input type="hidden" name="week" value={weekParam} />
      <button
        type="submit"
        disabled={isPublished || isPending}
        className="flex items-center gap-sm px-4 py-1.5 rounded-lg border border-transparent bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors shadow-[0_1px_3px_0_rgba(0,0,0,0.1)] relative overflow-hidden group disabled:opacity-60 disabled:pointer-events-none"
      >
        <div className="absolute inset-x-0 top-0 h-px bg-white/20"></div>
        <Icon
          name={isPending ? "progress_activity" : "publish"}
          className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
        />
        {isPublished
          ? dict.publish.published
          : isPending
            ? dict.publish.publishing
            : dict.publish.publishSchedule}
      </button>
    </form>
  );
}
