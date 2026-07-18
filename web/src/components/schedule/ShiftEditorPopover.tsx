"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

import { Icon } from "@/components/ui/Icon";
import { minutesToHHmm, parseHHmm } from "@/lib/dates";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import { translateRoleLabel } from "@/lib/i18n/role-labels";

/** The role labels the editor offers (mirrors the engine's `roleLabelForBlock`). */
export const ROLE_OPTIONS = ["Opening", "Midday", "Closing"] as const;
export type RoleLabel = (typeof ROLE_OPTIONS)[number];

export interface ShiftEditorValues {
  startMinutes: number;
  endMinutes: number;
  role: RoleLabel;
}

interface ShiftEditorPopoverProps {
  /** The clicked card/cell the panel anchors to; positioning tracks it on scroll. */
  anchorEl: HTMLElement;
  mode: "create" | "edit";
  initial: ShiftEditorValues;
  /** True while a mutation is in flight; freezes the controls. */
  pending: boolean;
  onSubmit: (values: ShiftEditorValues) => void;
  /** Present in edit mode: the red "Delete Shift" action. */
  onDelete?: () => void;
  onClose: () => void;
}

const fieldClasses =
  "w-full bg-surface border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-body-md text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none";

/**
 * The click-to-edit / click-to-create panel. Portaled to <body> and fixed-
 * positioned (mirroring the old gap popover) so the grid's overflow can't clip
 * it. Rendered off-screen for one frame, then measured and placed next to the
 * anchor — flipping above and clamping to the viewport when there isn't room.
 */
export function ShiftEditorPopover({
  anchorEl,
  mode,
  initial,
  pending,
  onSubmit,
  onDelete,
  onClose,
}: ShiftEditorPopoverProps) {
  const panelRef = useRef<HTMLFormElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const [start, setStart] = useState(minutesToHHmm(initial.startMinutes));
  const [end, setEnd] = useState(minutesToHHmm(initial.endMinutes));
  const [role, setRole] = useState<RoleLabel>(initial.role);
  const [error, setError] = useState<string | null>(null);
  const dict = useTranslations();

  const reposition = useCallback(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const rect = anchorEl.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const margin = 8;
    const left = Math.min(rect.left, window.innerWidth - panelRect.width - margin);
    const opensBelow = rect.bottom + panelRect.height + margin <= window.innerHeight;
    const top = opensBelow ? rect.bottom + 4 : rect.top - panelRect.height - 4;
    setCoords({ top: Math.max(margin, top), left: Math.max(margin, left) });
  }, [anchorEl]);

  useLayoutEffect(() => {
    reposition();
    const onScroll = () => reposition();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [reposition]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || anchorEl.contains(target)) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [anchorEl, onClose]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const startMinutes = parseHHmm(start);
    const endMinutes = parseHHmm(end);
    if (Number.isNaN(startMinutes) || Number.isNaN(endMinutes)) {
      setError(dict.shiftEditor.invalidTimes);
      return;
    }
    if (endMinutes <= startMinutes) {
      setError(dict.shiftEditor.endAfterStart);
      return;
    }
    onSubmit({ startMinutes, endMinutes, role });
  }

  return createPortal(
    <form
      ref={panelRef}
      onSubmit={handleSubmit}
      style={{
        position: "fixed",
        top: coords?.top ?? -9999,
        left: coords?.left ?? -9999,
        visibility: coords ? "visible" : "hidden",
      }}
      className="z-50 w-64 rounded-lg border border-outline-variant bg-surface shadow-[0_8px_24px_-4px_rgba(0,0,0,0.18)] overflow-hidden"
    >
      <div className="px-3 py-2 border-b border-outline-variant/60 bg-surface-container-low flex items-center gap-1.5">
        <Icon
          name={mode === "create" ? "add_circle" : "edit"}
          className="text-[16px] text-on-surface-variant"
        />
        <span className="font-label-md text-label-md font-semibold text-on-surface">
          {mode === "create" ? dict.shiftEditor.newShift : dict.shiftEditor.editShift}
        </span>
      </div>

      <div className="p-3 flex flex-col gap-3">
        <div className="flex gap-2">
          <label className="flex-1 flex flex-col gap-1">
            <span className="font-label-sm text-label-sm text-on-surface-variant">
              {dict.shiftEditor.startTime}
            </span>
            <input
              type="time"
              step={1800}
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setError(null);
              }}
              className={fieldClasses}
            />
          </label>
          <label className="flex-1 flex flex-col gap-1">
            <span className="font-label-sm text-label-sm text-on-surface-variant">
              {dict.shiftEditor.endTime}
            </span>
            <input
              type="time"
              step={1800}
              value={end}
              onChange={(e) => {
                setEnd(e.target.value);
                setError(null);
              }}
              className={fieldClasses}
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-label-sm text-on-surface-variant">
            {dict.shiftEditor.role}
          </span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as RoleLabel)}
            className={fieldClasses}
          >
            {ROLE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {translateRoleLabel(option, dict)}
              </option>
            ))}
          </select>
        </label>

        {error && <span className="font-label-sm text-label-sm text-error">{error}</span>}
      </div>

      <div className="px-3 py-2 border-t border-outline-variant/60 bg-surface-container-low flex items-center justify-between gap-2">
        {mode === "edit" && onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            disabled={pending}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-error font-label-md text-label-md font-semibold hover:bg-error/10 transition-colors disabled:opacity-60 disabled:pointer-events-none"
          >
            <Icon name="delete" className="text-[16px]" />
            {dict.shiftEditor.deleteShift}
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="px-2.5 py-1.5 rounded-lg font-label-md text-label-md text-on-surface-variant hover:bg-on-surface/5 transition-colors disabled:opacity-60"
          >
            {dict.common.cancel}
          </button>
          <button
            type="submit"
            disabled={pending}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors shadow-[0_1px_3px_0_rgba(0,0,0,0.1)] disabled:opacity-60 disabled:pointer-events-none"
          >
            {mode === "create" ? dict.shiftEditor.addShift : dict.common.save}
          </button>
        </div>
      </div>
    </form>,
    document.body,
  );
}
