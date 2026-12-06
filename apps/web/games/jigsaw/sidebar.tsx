"use client";

import type { RoomPlayerState } from "@playroom/shared";
import { useJigsawStore, type FeedEntry } from "@/store/jigsaw-store";
import { Scoreboard } from "./scoreboard";

/** The live scoreboard and the "who placed what" feed. */
export function JigsawSidebar({ youId, players }: { youId: string; players: RoomPlayerState[] }) {
  const seats = useJigsawStore((s) => s.seats);
  const feed = useJigsawStore((s) => s.feed);
  const nameOf = (userId: string) => seats.find((s) => s.userId === userId)?.name ?? "Someone";

  return (
    <aside className="flex flex-col gap-4 rounded-xl border bg-card p-3 text-sm xl:w-64 xl:shrink-0">
      <Scoreboard youId={youId} players={players} />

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
