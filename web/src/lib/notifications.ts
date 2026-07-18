/**
 * Email notifications (Phase 6.1) — server-only.
 *
 * Sends employees a "your schedule is published" email when a manager publishes
 * a week. Deliberately dependency-free: we call Resend's REST API with `fetch`
 * instead of pulling in an SDK, which keeps the serverless bundle light and
 * sidesteps the blocked npm registry (HANDOVER §II.2).
 *
 * Two modes, chosen by env:
 *   - No RESEND_API_KEY  → "mock" mode: the payload is logged to the server
 *     console instead of sent. This is the local/sandbox path — it lets the
 *     manager exercise the publish trigger without any external service.
 *   - RESEND_API_KEY set  → the email is actually sent via Resend.
 *
 * Sending is always best-effort: a failure (network, bad key, serverless
 * timeout) is caught and reported, never thrown, so it can't break a publish
 * that already succeeded in the database.
 *
 * Only ever imported by server code (app/actions.ts).
 *
 * i18n: each recipient gets their OWN `User.locale`, not the publishing
 * manager's — a schedule published by an English-reading manager can still
 * notify a pt-PT-reading employee correctly. Times/dates/hours are formatted
 * per-recipient (lib/dates.ts, lib/hours-view.ts), not pre-formatted once.
 */

import { formatDayDate, formatShiftRange, formatWeekLabel } from "@/lib/dates";
import { formatHours } from "@/lib/hours-view";
import { getDictionaryForLocale } from "@/lib/i18n/get-dictionary";
import type { Locale } from "@/lib/i18n/locales";
import { translateRoleLabel } from "@/lib/i18n/role-labels";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_FROM = "Artisan Bakeworks <onboarding@resend.dev>";

/** One employee's shifts for the published week (raw values — formatted per-recipient locale). */
export interface RecipientSchedule {
  name: string;
  email: string;
  locale: Locale;
  shifts: { startsAt: Date; endsAt: Date; role: string | null }[];
  totalHours: number;
}

export interface PublishNotification {
  storeName: string;
  weekStart: Date;
  recipients: RecipientSchedule[];
}

export interface NotificationResult {
  /** How many recipients we attempted to reach. */
  attempted: number;
  /** How many emails were actually accepted by the provider. */
  sent: number;
  /** How many failed to send (see server logs for details). */
  failed: number;
  /** True when no API key is configured and emails were only logged. */
  mocked: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildBody(
  store: string,
  weekStart: Date,
  r: RecipientSchedule,
): { subject: string; html: string; text: string } {
  const dict = getDictionaryForLocale(r.locale);
  const weekLabel = formatWeekLabel(weekStart, r.locale);
  const subject = dict.notifications.subject(weekLabel, store);

  const rows = r.shifts.map((s) => {
    const day = formatDayDate(s.startsAt, r.locale);
    const time = formatShiftRange(s.startsAt, s.endsAt, r.locale);
    const role = s.role ? ` · ${translateRoleLabel(s.role, dict)}` : "";
    return { line: `${day}: ${time}${role}`, day, time, role };
  });

  const totalHoursLabel = formatHours(r.totalHours, r.locale);

  const textLines =
    rows.length > 0 ? rows.map((row) => `  • ${row.line}`).join("\n") : `  • ${dict.notifications.noShifts}`;

  const text = [
    dict.notifications.greeting(r.name),
    ``,
    dict.notifications.publishedLine(store, weekLabel),
    ``,
    dict.notifications.yourShifts(r.totalHours) + ` (${totalHoursLabel})`,
    textLines,
    ``,
    dict.notifications.signInHint,
  ].join("\n");

  const htmlRows =
    rows.length > 0
      ? rows
          .map(
            (row) =>
              `<tr><td style="padding:6px 12px;border-bottom:1px solid #eee;font-weight:600;">${escapeHtml(
                row.day,
              )}</td><td style="padding:6px 12px;border-bottom:1px solid #eee;">${escapeHtml(
                row.time,
              )}${row.role ? escapeHtml(row.role) : ""}</td></tr>`,
          )
          .join("")
      : `<tr><td colspan="2" style="padding:6px 12px;color:#666;">${escapeHtml(dict.notifications.noShifts)}</td></tr>`;

  const html = `
  <div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;color:#1c1b1f;">
    <h2 style="font-size:18px;margin:0 0 4px;">${escapeHtml(dict.notifications.heading)}</h2>
    <p style="margin:0 0 16px;color:#49454f;">${escapeHtml(dict.notifications.subheading(store, weekLabel))}</p>
    <p style="margin:0 0 12px;">${escapeHtml(dict.notifications.greeting(r.name))} ${escapeHtml(
      dict.notifications.yourShifts(r.totalHours),
    )} (${escapeHtml(totalHoursLabel)})</p>
    <table style="border-collapse:collapse;width:100%;font-size:14px;">${htmlRows}</table>
    <p style="margin:16px 0 0;color:#49454f;font-size:13px;">${escapeHtml(dict.notifications.signInHint)}</p>
  </div>`.trim();

  return { subject, html, text };
}

async function sendOne(
  from: string,
  apiKey: string,
  recipient: RecipientSchedule,
  body: { subject: string; html: string; text: string },
): Promise<boolean> {
  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [recipient.email],
        subject: body.subject,
        html: body.html,
        text: body.text,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error(`[notifications] Resend rejected ${recipient.email} (${res.status}): ${detail}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[notifications] Failed to send to ${recipient.email}:`, err);
    return false;
  }
}

/**
 * Notifies each recipient that the week's schedule is published. Returns a
 * summary the caller surfaces to the manager (e.g. "6 employees notified").
 * Never throws.
 */
export async function notifySchedulePublished(
  input: PublishNotification,
): Promise<NotificationResult> {
  const { storeName, weekStart, recipients } = input;
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || DEFAULT_FROM;

  if (recipients.length === 0) {
    return { attempted: 0, sent: 0, failed: 0, mocked: !apiKey };
  }

  // Mock mode: log what would have been sent so the trigger is testable locally.
  if (!apiKey) {
    console.info(
      `[notifications] MOCK — no RESEND_API_KEY set. Would email ${recipients.length} recipient(s) about "${storeName}":`,
    );
    for (const r of recipients) {
      console.info(`  → ${r.name} <${r.email}> [${r.locale}] · ${r.shifts.length} shift(s), ${r.totalHours}h`);
    }
    return { attempted: recipients.length, sent: 0, failed: 0, mocked: true };
  }

  const results = await Promise.allSettled(
    recipients.map((r) => sendOne(from, apiKey, r, buildBody(storeName, weekStart, r))),
  );
  const sent = results.filter((r) => r.status === "fulfilled" && r.value).length;

  return {
    attempted: recipients.length,
    sent,
    failed: recipients.length - sent,
    mocked: false,
  };
}
