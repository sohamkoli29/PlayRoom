"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, Maximize, PartyPopper, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useJigsawStore } from "@/store/jigsaw-store";

type Props = {
  total: number;
  loading: boolean;
  error: string | null;
  /** Single player shows its own finish card; in a room the results screen takes over. */
  showFinishCard: boolean;
  onFit: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onRestart?: () => void;
};

/** HTML controls over the canvas: progress, timer, zoom and the finish card. */
export function BoardHud({ total, loading, error, showFinishCard, onFit, onZoomIn, onZoomOut, onRestart }: Props) {
  const placed = useJigsawStore((s) => s.placed);
  const startedAt = useJigsawStore((s) => s.startedAt);
  const finishedAt = useJigsawStore((s) => s.finishedAt);
  const endsAt = useJigsawStore((s) => s.endsAt);

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
        <div
          className="pointer-events-auto flex items-center gap-3 rounded-lg bg-background/90 px-3 py-1.5 text-sm shadow-sm backdrop-blur"
          data-dock-avoid
        >
          <span className="font-medium tabular-nums" aria-live="polite">
            {placed} / {total} placed
          </span>
          <span className="text-muted-foreground tabular-nums">
            <Clock startedAt={startedAt} finishedAt={finishedAt} endsAt={endsAt} />
          </span>
        </div>
        <div className="pointer-events-auto flex gap-1 rounded-lg bg-background/90 p-1 shadow-sm backdrop-blur">
          <Button size="icon-sm" variant="ghost" onClick={onZoomOut} aria-label="Zoom out">
            <ZoomOut />
          </Button>
          <Button size="icon-sm" variant="ghost" onClick={onZoomIn} aria-label="Zoom in">
            <ZoomIn />
          </Button>
          <Button size="sm" variant="ghost" onClick={onFit}>
            <Maximize /> Fit to screen
          </Button>
        </div>
      </div>

      {(loading || error) && (
        <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          {error ?? (
            <>
              <LoaderCircle className="size-4 animate-spin" /> Cutting the pieces…
            </>
          )}
        </div>
      )}

      {showFinishCard && finishedAt !== null && startedAt !== null && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
          <div className="pointer-events-auto flex animate-in flex-col items-center gap-3 rounded-2xl bg-background/95 px-8 py-6 text-center shadow-xl backdrop-blur duration-500 zoom-in-75 fade-in">
            <PartyPopper className="size-10 animate-bounce text-amber-500" />
            <p className="text-2xl font-bold">Puzzle complete!</p>
            <p className="text-muted-foreground">
              {total} pieces in <span className="font-medium text-foreground">{formatTime(finishedAt - startedAt)}</span>
            </p>
            {onRestart && <Button onClick={onRestart}>New puzzle</Button>}
          </div>
        </div>
      )}
    </>
  );
}

/** Time played, or with a time limit a countdown that turns red in the last minute. */
function Clock({
  startedAt,
  finishedAt,
  endsAt,
}: {
  startedAt: number | null;
  finishedAt: number | null;
  endsAt: number | null;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (finishedAt !== null) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [finishedAt]);
  if (startedAt === null) return null;
  if (endsAt !== null) {
    const left = Math.max(0, endsAt - (finishedAt ?? now));
    return (
      <span className={cn(left < 60_000 && "font-medium text-destructive")} aria-label="Time left">
        {formatTime(left + 999)} left
      </span>
    );
  }
  return <>{formatTime((finishedAt ?? now) - startedAt)}</>;
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
