"use client";

import { useRouter } from "next/navigation";

import type { StoreOption } from "@/lib/types";

interface StoreSelectProps {
  stores: StoreOption[];
  selectedStoreId: string;
  /** Route to navigate to on change; "store" is appended/overwritten in its query string. */
  basePath: string;
  /**
   * Extra query params to preserve across the navigation (e.g. the visible
   * week). Plain strings only — this crosses from a Server Component, and
   * functions can't be passed across that boundary without "use server".
   */
  extraParams?: Record<string, string>;
}

export function StoreSelect({ stores, selectedStoreId, basePath, extraParams }: StoreSelectProps) {
  const router = useRouter();
  const buildHref = (storeId: string) => {
    const params = new URLSearchParams({ ...extraParams, store: storeId });
    return `${basePath}?${params.toString()}`;
  };
  return (
    <select
      className="font-label-md text-label-md bg-surface border border-outline-variant rounded-lg px-3 py-1.5 text-on-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
      value={selectedStoreId}
      onChange={(event) => router.push(buildHref(event.target.value))}
    >
      {stores.map((store) => (
        <option key={store.id} value={store.id}>
          {store.name}
        </option>
      ))}
    </select>
  );
}
