"use client";

import { Flame } from "lucide-react";
import { LayoutGroup, motion } from "framer-motion";
import { JIGSAW_STREAK_FROM, SEAT_COLOURS, rankScores, type RoomPlayerState } from "@playroom/shared";
import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";
import { useJigsawStore } from "@/store/jigsaw-store";

/**
 * Live scoreboard: rank, avatar, name, score, placed count, and a flame with the
 * streak count while the ×1.5 streak is on. Scores come from the server only.
 */
export function Scoreboard({ youId, players }: { youId: string; players: RoomPlayerState[] }) {
  const seats = useJigsawStore((s) => s.seats);
  const imageOf = (userId: string) => players.find((p) => p.id === userId)?.image ?? null;
  // Equal scores: more pieces placed first, then join order.
  const ranked = rankScores([...seats].sort((a, b) => b.placed - a.placed));

  return (
    <section aria-label="Scoreboard" data-dock-avoid>
      <h2 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Scoreboard</h2>
      <LayoutGroup>
        <ol className="flex flex-col gap-1">
          {ranked.map((seat) => {
            const onStreak = seat.streak >= JIGSAW_STREAK_FROM;
            return (
              <motion.li
                key={seat.userId}
                layout
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
                className={cn(
                  "flex items-center gap-2 rounded-md px-1.5 py-1",
                  seat.userId === youId && "bg-muted",
                )}
              >
                <span className="w-4 text-right font-mono text-xs text-muted-foreground tabular-nums">
                  {seat.rank}
                </span>
                <span className="relative shrink-0">
                  <UserAvatar name={seat.name} image={imageOf(seat.userId)} className="size-7" />
                  <span
                    className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-card"
                    style={{ backgroundColor: SEAT_COLOURS[seat.colour] }}
                    aria-hidden
                  />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {seat.name}
                  {seat.userId === youId && <span className="text-muted-foreground"> (you)</span>}
                </span>
                {onStreak && (
                  <span
                    className="flex items-center text-xs font-semibold text-orange-500"
                    aria-label={`On a streak of ${seat.streak}`}
                    title={`Streak: ${seat.streak} in a row`}
                  >
                    <Flame className="size-3.5" aria-hidden />
                    {seat.streak}
                  </span>
                )}
                <span className="text-right leading-tight">
                  <span className="block font-mono font-semibold tabular-nums" aria-label={`${seat.score} points`}>
                    {seat.score}
                  </span>
                  <span className="block text-[10px] text-muted-foreground tabular-nums">{seat.placed} placed</span>
                </span>
              </motion.li>
            );
          })}
        </ol>
      </LayoutGroup>
    </section>
  );
}
