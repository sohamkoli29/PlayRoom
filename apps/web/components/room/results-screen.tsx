"use client";

import { useState } from "react";
import Image from "next/image";
import { Flame, RotateCcw, Trophy } from "lucide-react";
import { toast } from "sonner";
import { rankScores, type AckResponse, type GameOverPayload } from "@playroom/shared";
import { BadgeIcons } from "@/components/badge-icons";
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

/**
 * End-of-game screen shared by every game: the team result, ranked players with
 * their badges, Play again (host) and Leave. Everything shown comes from game:over.
 */
export function ResultsScreen({ results, youId, isHost, presentIds, onPlayAgain, onLeave }: Props) {
  const [pending, setPending] = useState(false);
  const ranked = rankScores(results.scores);
  // Games that place pieces (the jigsaw) also show each player's count and streak.
  const showPlaced = results.placedBy !== undefined;
  const team = results.jigsaw;
  // Games with badges highlight the MVP; others highlight first place.
  const hasBadges = results.scores.some((s) => s.badges.length > 0);
  const highlighted = (entry: (typeof ranked)[number]) =>
    hasBadges ? entry.badges.includes("mvp") : entry.rank === 1;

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
          {team ? "Team result below. " : `Game time ${formatDuration(results.durationSec)}. `}
          Each player&apos;s score is added to their total points.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {team && (
          <div className="flex flex-col gap-4 rounded-lg border bg-muted/40 p-3 sm:flex-row sm:items-center">
            <div className="relative aspect-4/3 w-full shrink-0 overflow-hidden rounded-md border bg-muted sm:w-40">
              {team.imageUrl ? (
                <Image
                  src={team.imageUrl}
                  alt="The puzzle picture"
                  fill
                  unoptimized
                  sizes="160px"
                  className={cn("object-cover", results.reason !== "completed" && "opacity-70 grayscale-[40%]")}
                />
              ) : (
                // An uploaded photo is deleted as the game ends.
                <p className="flex size-full items-center justify-center p-2 text-center text-xs text-muted-foreground">
                  Your photo was deleted when the game ended
                </p>
              )}
            </div>
            <dl className="grid flex-1 grid-cols-3 gap-2 text-center sm:text-left">
              <div>
                <dt className="text-xs text-muted-foreground">Result</dt>
                <dd className="font-semibold">{results.reason === "time-up" ? "Time's up" : "Completed!"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Team time</dt>
                <dd className="font-semibold tabular-nums">{formatDuration(results.durationSec)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Pieces placed</dt>
                <dd className="font-semibold tabular-nums">
                  {team.piecesPlaced} / {team.piecesTotal}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {ranked.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nobody scored this time.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {ranked.map((entry) => (
              <li
                key={entry.userId}
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-3 py-2",
                  highlighted(entry) && "border-amber-500/50 bg-amber-500/10",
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
                <BadgeIcons badges={entry.badges} />
                {showPlaced && (
                  <span className="shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                    <span className="block">{entry.placed} placed</span>
                    <span className="flex items-center justify-end gap-0.5">
                      <Flame className="size-3" aria-hidden /> best streak {entry.bestStreak}
                    </span>
                  </span>
                )}
                <span className="w-16 text-right">
                  <span className="block font-mono text-xl font-bold tabular-nums">{entry.score}</span>
                  <span className="block text-xs text-muted-foreground">points</span>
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
