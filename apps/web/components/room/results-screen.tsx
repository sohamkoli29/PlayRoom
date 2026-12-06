"use client";

import { useState } from "react";
import { RotateCcw, Trophy } from "lucide-react";
import { toast } from "sonner";
import { CREDIT_REWARDS, rankScores, type AckResponse, type GameOverPayload } from "@playroom/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";
import { LeaveRoomButton } from "./leave-room-button";

const MEDALS = ["🥇", "🥈", "🥉"];

type Props = {
  results: GameOverPayload;
  youId: string;
  isHost: boolean;
  /** Ids of players still in the room, so leavers can be marked. */
  presentIds: ReadonlySet<string>;
  onPlayAgain: () => Promise<AckResponse>;
  onLeave: () => Promise<AckResponse>;
};

function formatDuration(totalSec: number) {
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return min > 0 ? `${min} min ${sec} s` : `${sec} s`;
}

/** End-of-game screen shared by every game: ranked players, Play again and Leave. */
export function ResultsScreen({ results, youId, isHost, presentIds, onPlayAgain, onLeave }: Props) {
  const [pending, setPending] = useState(false);
  const ranked = rankScores(results.scores);
  // Games that place pieces (the jigsaw) also show each player's count.
  const showPlaced = results.placedBy !== undefined;

  async function playAgain() {
    setPending(true);
    const result = await onPlayAgain();
    setPending(false);
    if (!result.ok) toast.error(result.error);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-2xl">
          <Trophy className="size-6 text-amber-500" /> Results
        </CardTitle>
        <CardDescription>
          {results.reason === "time-up" && "Time's up! "}
          {results.reason === "completed" && "Puzzle complete! "}
          Game time {formatDuration(results.durationSec)}. Credits go to each player&apos;s total
          points: 1st {CREDIT_REWARDS.first}, 2nd {CREDIT_REWARDS.second}, 3rd {CREDIT_REWARDS.third}, everyone
          else who scored {CREDIT_REWARDS.played}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {ranked.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nobody scored this time.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {ranked.map((entry) => (
              <li
                key={entry.userId}
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-3 py-2",
                  entry.rank === 1 && "border-amber-500/50 bg-amber-500/10",
                  entry.userId === youId && "ring-2 ring-primary/40",
                )}
              >
                <span className="w-8 text-center text-lg font-bold tabular-nums" aria-label={`Rank ${entry.rank}`}>
                  {MEDALS[entry.rank - 1] ?? entry.rank}
                </span>
                <UserAvatar name={entry.name} image={entry.image} className="size-9" />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {entry.name}
                  {entry.userId === youId && <span className="text-muted-foreground"> (you)</span>}
                </span>
                {!presentIds.has(entry.userId) && <Badge variant="outline">Left</Badge>}
                {showPlaced && (
                  <span className="text-right text-sm text-muted-foreground tabular-nums">
                    {entry.placed} placed
                  </span>
                )}
                <span className="text-right">
                  <span className="block font-mono text-xl font-bold tabular-nums">{entry.score}</span>
                  <span className="block text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    +{entry.credits} credits
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          {isHost ? (
            <Button size="lg" onClick={() => void playAgain()} disabled={pending}>
              <RotateCcw /> {pending ? "Opening lobby…" : "Play again"}
            </Button>
          ) : (
            <p className="mr-auto text-sm text-muted-foreground">
              Waiting for the host to start another round…
            </p>
          )}
          <LeaveRoomButton onLeave={onLeave} />
        </div>
      </CardContent>
    </Card>
  );
}
