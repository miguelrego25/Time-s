import { getT } from "@/lib/i18n/server";

/**
 * Route-level loading UI (Phase 6.1) for the authenticated app group. Next
 * streams this in while a segment's Server Component data resolves (schedule
 * reads run the engine's validator, so the first paint isn't instant). It
 * renders inside the persistent AppShell, so it only fills the content area.
 *
 * A neutral skeleton: a toolbar strip plus a shimmer of sidebar + grid rows.
 */
export default async function AppLoading() {
  const { dict } = await getT();
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden bg-background" aria-busy="true">
      <span className="sr-only">{dict.common.loading}</span>

      {/* Toolbar strip */}
      <div className="flex-none px-margin py-md border-b border-outline-variant bg-surface flex items-center justify-between gap-md">
        <div className="h-6 w-48 rounded-md bg-surface-variant animate-pulse" />
        <div className="flex items-center gap-sm">
          <div className="h-8 w-32 rounded-lg bg-surface-variant animate-pulse" />
          <div className="h-8 w-40 rounded-lg bg-surface-variant animate-pulse" />
          <div className="h-8 w-28 rounded-lg bg-surface-variant animate-pulse hidden sm:block" />
        </div>
      </div>

      {/* Sidebar + grid shimmer */}
      <div className="flex-grow flex overflow-hidden">
        <div className="w-64 flex-shrink-0 border-r border-outline-variant bg-surface p-4 hidden md:flex flex-col gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="h-4 w-24 rounded bg-surface-variant animate-pulse" />
              <div className="h-2.5 w-full rounded-full bg-surface-variant animate-pulse" />
            </div>
          ))}
        </div>
        <div className="flex-grow p-4 flex flex-col gap-3 overflow-hidden">
          {Array.from({ length: 6 }).map((_, row) => (
            <div key={row} className="flex gap-3">
              {Array.from({ length: 7 }).map((_, col) => (
                <div
                  key={col}
                  className="h-16 flex-1 min-w-0 rounded-lg bg-surface-variant animate-pulse"
                  style={{ animationDelay: `${(row + col) * 40}ms` }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
