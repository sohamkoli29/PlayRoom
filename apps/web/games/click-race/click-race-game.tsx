"use client";

import { useEffect, useState } from "react";
import { MousePointerClick } from "lucide-react";
import {
  CLICK_RACE_MAX_CLICKS_PER_SEC,
  ClickRaceEvents,
  clickRaceStateSchema,
  type ClickRaceState,
} from "@playroom/shared";
import { Card, CardContent } from "@/components/ui/card";
import { UserAvatar } from "@/components/user-avatar";
import type { GameViewProps } from "@/games/types";
import { cn } from "@/lib/utils";

type Synced = { data: ClickRaceState; endsAt: number };

/** Click Race view: a big tap button, a countdown and live score bars. */
export default function ClickRaceGame({ youId, channel }: GameViewProps) {
  const [synced, setSynced] = useState<Synced | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const off = channel.on(ClickRaceEvents.State, (raw) => {
      const parsed = clickRaceStateSchema.safeParse(raw);
      // The server sends time left, not a clock time, so device clocks don't matter.
      if (parsed.success) setSynced({ data: parsed.data, endsAt: Date.now() + parsed.data.remainingMs });
    });
    void channel.sync();
    const tick = setInterval(() => setNow(Date.now()), 100);
    return () => {
      off();
      clearInterval(tick);
    };
  }, [channel]);

  if (!synced) {
    return <p className="p-8 text-center text-sm text-muted-foreground">Getting ready…</p>;
  }

  const { data, endsAt } = synced;
  const remainingMs = Math.max(0, endsAt - now);
  const secondsLeft = Math.ceil(remainingMs / 1000);
  const timeUp = remainingMs === 0;
  const scores = [...data.scores].sort((a, b) => b.score - a.score);
  const best = Math.max(1, ...scores.map((s) => s.score));
  const mine = data.scores.find((s) => s.userId === youId)?.score ?? 0;

  return (
    <Card>
      <CardContent className="flex flex-col gap-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Time left</p>
            <p
              className={cn(
                "font-mono text-5xl font-bold tabular-nums",
                secondsLeft <= 5 && !timeUp && "text-destructive",
              )}
              aria-live="off"
            >
              {timeUp ? "0" : secondsLeft}s
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm text-muted-foreground">Your taps</p>
            <p className="font-mono text-5xl font-bold tabular-nums">{mine}</p>
          </div>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div
            className="h-full bg-primary transition-[width] duration-100 ease-linear"
            style={{ width: `${(remainingMs / (data.durationSec * 1000)) * 100}%` }}
          />
        </div>

        <button
          type="button"
          disabled={timeUp}
          onClick={() => channel.send(ClickRaceEvents.Click)}
          className={cn(
            "mx-auto flex size-48 touch-manipulation select-none flex-col items-center justify-center gap-2 rounded-full",
            "bg-primary text-xl font-bold text-primary-foreground shadow-lg transition-transform",
            "active:scale-95 focus-visible:ring-4 focus-visible:ring-ring/50 focus-visible:outline-none",
            "disabled:cursor-not-allowed disabled:opacity-50 sm:size-56",
          )}
        >
          <MousePointerClick className="size-10" />
          {timeUp ? "Time's up!" : "TAP!"}
        </button>
        <p className="text-center text-xs text-muted-foreground">
          Up to {CLICK_RACE_MAX_CLICKS_PER_SEC} taps a second count. Space or Enter works too.
        </p>

        <ul className="flex flex-col gap-3" aria-label="Live scores">
          {scores.map((entry) => (
            <li key={entry.userId} className="flex items-center gap-3">
              <UserAvatar name={entry.name} image={entry.image} className="size-8" />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="truncate font-medium">
                    {entry.name}
                    {entry.userId === youId && <span className="text-muted-foreground"> (you)</span>}
                  </span>
                  <span className="font-mono tabular-nums">{entry.score}</span>
                </div>
                <div className="mt-1 h-3 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full rounded-full transition-[width] duration-100",
                      entry.userId === youId ? "bg-primary" : "bg-muted-foreground/60",
                    )}
                    style={{ width: `${(entry.score / best) * 100}%` }}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
