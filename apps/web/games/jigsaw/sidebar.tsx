"use client";

import { SEAT_COLOURS } from "@playroom/shared";
import { useJigsawStore, type FeedEntry } from "@/store/jigsaw-store";

/** Seat colours with each player's placed count, and the live "who placed what" feed. */
export function JigsawSidebar({ youId }: { youId: string }) {
  const seats = useJigsawStore((s) => s.seats);
  const feed = useJigsawStore((s) => s.feed);
  const nameOf = (userId: string) => seats.find((s) => s.userId === userId)?.name ?? "Someone";

  return (
    <aside className="flex flex-col gap-4 rounded-xl border bg-card p-3 text-sm xl:w-56 xl:shrink-0">
      <section aria-label="Players">
        <h2 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Players</h2>
        <ul className="flex flex-col gap-1.5">
          {[...seats]
            .sort((a, b) => b.placed - a.placed)
            .map((seat) => (
              <li key={seat.userId} className="flex items-center gap-2">
                <span
                  className="size-3 shrink-0 rounded-full"
                  style={{ backgroundColor: SEAT_COLOURS[seat.colour] }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">
                  {seat.name}
                  {seat.userId === youId && <span className="text-muted-foreground"> (you)</span>}
                </span>
                <span className="font-mono tabular-nums" aria-label={`${seat.placed} placed`}>
                  {seat.placed}
                </span>
              </li>
            ))}
        </ul>
      </section>

      <section aria-label="Activity" className="min-h-0">
        <h2 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Activity</h2>
        {feed.length === 0 ? (
          <p className="text-muted-foreground">Nothing placed yet.</p>
        ) : (
          <ol className="flex max-h-48 flex-col-reverse gap-1 overflow-y-auto xl:max-h-[50dvh]" aria-live="polite">
            {feed.map((entry) => (
              <li key={entry.key} className="text-muted-foreground">
                <span className="font-medium text-foreground">{entry.by === youId ? "You" : nameOf(entry.by)}</span>{" "}
                {describe(entry)}
              </li>
            ))}
          </ol>
        )}
      </section>
    </aside>
  );
}

function describe(entry: FeedEntry) {
  const pieces = entry.count === 1 ? "a piece" : `${entry.count} pieces`;
  return entry.kind === "placed" ? `placed ${pieces}` : `joined ${pieces}`;
}
