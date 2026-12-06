"use client";

import { useJigsawStore } from "@/store/jigsaw-store";
import { GameLoading } from "@/components/room/game-loading";
import type { GameViewProps } from "../types";
import { JigsawBoard } from "./board";
import { JigsawSidebar } from "./sidebar";
import { useJigsawSync } from "./use-jigsaw-sync";

/**
 * The jigsaw in a room. The game server holds the board; this view rebuilds it
 * from the server's snapshot, drags optimistically and applies the server's
 * moves, snaps and placements as they arrive.
 */
export default function JigsawGame({ youId, channel, players }: GameViewProps) {
  const { meta, error, net } = useJigsawSync(channel, youId);
  const puzzle = useJigsawStore((s) => s.puzzle);

  if (error) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed p-6 text-center text-muted-foreground">
        {error}
      </div>
    );
  }
  if (!meta || !puzzle) return <GameLoading />;
  return (
    <div className="flex flex-col gap-3 xl:flex-row">
      {/* Fixed height (not flex-1) so the board has a real height on narrow screens too. */}
      <div className="h-[calc(100dvh-14rem)] min-h-96 min-w-0 xl:flex-1">
        <JigsawBoard puzzle={puzzle} imageSrc={meta.imageUrl} ghostImage={meta.ghostImage} net={net} />
      </div>
      <JigsawSidebar youId={youId} players={players} />
    </div>
  );
}
