"use client";

import { useEffect, useState } from "react";
import { TemplateGameEvents, templateGameStateSchema, type TemplateGameState } from "@playroom/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { UserAvatar } from "@/components/user-avatar";
import type { GameViewProps } from "@/games/types";
import { cn } from "@/lib/utils";

// @template-only Starter copied by `pnpm new-game` (see docs/ADDING_A_GAME.md); not registered anywhere.
type Synced = { data: TemplateGameState; endsAt: number };

/**
 * Template Game view. It only draws what the server sends and sends the player's
 * input; it never decides points. The lobby, dock, results screen and saving are
 * the platform's job.
 */
export default function TemplateGameView({ youId, channel }: GameViewProps) {
  const [synced, setSynced] = useState<Synced | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const off = channel.on(TemplateGameEvents.State, (raw) => {
      // Validate server payloads too: a bad one is ignored, not rendered.
      const parsed = templateGameStateSchema.safeParse(raw);
      // The server sends time left, not a clock time, so device clocks don't matter.
      if (parsed.success) setSynced({ data: parsed.data, endsAt: Date.now() + parsed.data.remainingMs });
    });
    // Ask for the full state once mounted, so the first update is never missed.
    void channel.sync();
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => {
      off();
      clearInterval(tick);
    };
  }, [channel]);

  if (!synced) {
    return <p className="p-8 text-center text-sm text-muted-foreground">Getting ready…</p>;
  }

  const { data, endsAt } = synced;
  const secondsLeft = Math.ceil(Math.max(0, endsAt - now) / 1000);
  const timeUp = secondsLeft === 0;
  const scores = [...data.scores].sort((a, b) => b.score - a.score);

  return (
    <Card>
      <CardContent className="flex flex-col gap-6">
        {/* data-dock-avoid: the floating dock bubble slides clear of this bar. */}
        <div data-dock-avoid className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Time left</p>
            <p className="font-mono text-4xl font-bold tabular-nums">{secondsLeft}s</p>
          </div>
          <p className="text-sm text-muted-foreground">{data.durationSec}-second round</p>
        </div>

        <Button
          size="lg"
          className="mx-auto h-24 w-full max-w-xs text-xl"
          disabled={timeUp}
          onClick={() => channel.send(TemplateGameEvents.Press)}
        >
          {timeUp ? "Time's up!" : "Press me"}
        </Button>

        <ul className="flex flex-col gap-2" aria-label="Live scores">
          {scores.map((entry) => (
            <li key={entry.userId} className="flex items-center gap-3">
              <UserAvatar name={entry.name} image={entry.image} className="size-8" />
              <span className={cn("min-w-0 flex-1 truncate", entry.userId === youId && "font-semibold")}>
                {entry.name}
                {entry.userId === youId && <span className="text-muted-foreground"> (you)</span>}
              </span>
              <span className="font-mono tabular-nums">{entry.score}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
