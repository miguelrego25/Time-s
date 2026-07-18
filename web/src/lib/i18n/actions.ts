"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { LOCALE_COOKIE, SUPPORTED_LOCALES } from "@/lib/i18n/locales";

const localeSchema = z.enum(SUPPORTED_LOCALES);

/** One year — long-lived like any other display preference. */
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Sets the display language: cookie for immediate/per-device effect, plus
 * `User.locale` when signed in so the choice follows the person across
 * devices. Invalid input is silently ignored (no user-facing error path for
 * a control that only ever sends one of the two known values).
 */
export async function setLocale(locale: string): Promise<void> {
  const parsed = localeSchema.safeParse(locale);
  if (!parsed.success) return;

  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE, parsed.data, {
    path: "/",
    maxAge: COOKIE_MAX_AGE,
    sameSite: "lax",
  });

  const user = await getCurrentUser();
  if (user) {
    await prisma.user.update({ where: { id: user.id }, data: { locale: parsed.data } });
  }

  revalidatePath("/", "layout");
}
