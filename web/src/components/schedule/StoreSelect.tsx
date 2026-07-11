"use client";

import { useRouter } from "next/navigation";

import type { StoreOption } from "@/lib/types";

interface StoreSelectProps {
  stores: StoreOption[];
  selectedStoreId: string;
  /** Preserved on navigation so switching store keeps the visible week. */
  weekParam: string;
}

export function StoreSelect({ stores, selectedStoreId, weekParam }: StoreSelectProps) {
  const router = useRouter();
  return (
    <select
      className="font-label-md text-label-md bg-surface border border-outline-variant rounded-lg px-3 py-1.5 text-on-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
      value={selectedStoreId}
      onChange={(event) =>
        router.push(`/?store=${event.target.value}&week=${weekParam}`)
      }
    >
      {stores.map((store) => (
        <option key={store.id} value={store.id}>
          {store.name}
        </option>
      ))}
    </select>
  );
}
