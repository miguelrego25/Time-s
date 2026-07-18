import { cache } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";

import { prisma } from "@/lib/db";
import type { User } from "@/generated/prisma/client";

/**
 * Resolves the signed-in Clerk identity to its pre-provisioned employee
 * record. Employees/managers are seeded into `User` (with Rank, contract
 * hours, role, home store) before they ever sign in — there is no self-serve
 * signup that creates a schedulable employee. On first sign-in we link the
 * Clerk id to the `User` row matched by email; after that, `clerkId` is the
 * lookup key. A Clerk account whose email has no matching roster row is
 * authenticated but not provisioned (returns null) — the caller decides how
 * to handle that (see NotProvisionedState).
 *
 * Wrapped in React `cache` so the layout and page of a single request share
 * one lookup instead of re-hitting Clerk + Prisma per call.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const { userId: clerkId } = await auth();
  if (!clerkId) return null;

  const byClerkId = await prisma.user.findUnique({ where: { clerkId } });
  if (byClerkId) return byClerkId;

  const clerkUser = await currentUser();
  const email = clerkUser?.primaryEmailAddress?.emailAddress;
  if (!email) return null;

  const byEmail = await prisma.user.findUnique({ where: { email } });
  if (!byEmail) return null;

  return prisma.user.update({ where: { id: byEmail.id }, data: { clerkId } });
});
