import { Skeleton } from "@/components/ui/skeleton";

/** Catalogue skeleton while the games load from Neon (it can be waking from idle). */
export default function GamesLoading() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12" aria-busy="true">
      {/* The real heading, so the page's first paint already shows it. */}
      <h1 className="text-3xl font-bold tracking-tight">Games</h1>
      <span className="sr-only">Loading games…</span>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex flex-col gap-4 overflow-hidden rounded-xl border pb-4">
            <Skeleton className="aspect-[5/3] w-full rounded-none" />
            <div className="flex flex-col gap-2 px-4">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </div>
            <Skeleton className="mx-4 h-8" />
          </li>
        ))}
      </ul>
    </main>
  );
}
