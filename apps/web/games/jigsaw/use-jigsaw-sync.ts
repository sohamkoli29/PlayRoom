"use client";

import { useEffect, useMemo, useState } from "react";
import { generatePuzzle, type Puzzle } from "@playroom/jigsaw-core";
import { toast } from "sonner";
import {
  JIGSAW_STREAK_FROM,
  JIGSAW_STREAK_MULTIPLIER,
  JigsawEvents as E,
  jigsawSeatsSchema,
  jigsawStateSchema,
  pieceGrabDeniedSchema,
  pieceHeldSchema,
  pieceMovedSchema,
  piecePlacedSchema,
  pieceRotatedSchema,
  pieceSnappedSchema,
  scoreUpdateSchema,
  type JigsawStatePayload,
} from "@playroom/shared";
import type { GameChannel } from "@/games/types";
import { playSound, vibrate } from "@/lib/sounds";
import { useJigsawStore } from "@/store/jigsaw-store";
import type { BoardNet } from "./board";

export type JigsawMeta = Pick<JigsawStatePayload, "imageUrl" | "ghostImage">;

type PuzzleInputs = "seed" | "pieceCount" | "imageWidth" | "imageHeight" | "knobStyle" | "knobsPerEdge" | "cutStyle" | "rotation";
function puzzleKey(s: Pick<JigsawStatePayload, PuzzleInputs>) {
  return [s.seed, s.pieceCount, s.imageWidth, s.imageHeight, s.knobStyle, s.knobsPerEdge, s.cutStyle, s.rotation].join(":");
}

/**
 * Wires the jigsaw store to the game server: rebuilds the board from each
 * jigsaw:init / jigsaw:state (seed + server positions) and applies every
 * server decision. Every payload is checked with the shared Zod schemas.
 */
export function useJigsawSync(channel: GameChannel, youId: string) {
  const [meta, setMeta] = useState<JigsawMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cached: { key: string; puzzle: Puzzle } | null = null;
    const store = () => useJigsawStore.getState();

    const onState = (raw: unknown) => {
      const parsed = jigsawStateSchema.safeParse(raw);
      if (!parsed.success) return;
      const state = parsed.data;
      const key = puzzleKey(state);
      if (cached?.key !== key) {
        try {
          // Every client cuts the same pieces from the same seed and inputs.
          const puzzle = generatePuzzle({
            seed: state.seed,
            imageWidth: state.imageWidth,
            imageHeight: state.imageHeight,
            pieceCount: state.pieceCount,
            knobStyle: state.knobStyle,
            knobsPerEdge: state.knobsPerEdge,
            cutStyle: state.cutStyle,
            rotation: state.rotation,
          });
          if (puzzle.cols !== state.cols || puzzle.rows !== state.rows) {
            setError("This puzzle doesn't match the game server's. Refresh the page to try again.");
            return;
          }
          cached = { key, puzzle };
        } catch (e) {
          setError(e instanceof Error ? e.message : "Couldn't cut this puzzle");
          return;
        }
      }
      store().hydrate(cached.puzzle, state);
      setMeta({ imageUrl: state.imageUrl, ghostImage: state.ghostImage });
      setError(null);
    };

    const offs = [
      channel.on(E.Init, onState),
      channel.on(E.State, onState),
      channel.on(E.PieceMoved, (raw) => {
        const m = pieceMovedSchema.safeParse(raw);
        if (m.success) store().moveGroup(m.data.pieceId, m.data.x, m.data.y);
      }),
      channel.on(E.PieceSnapped, (raw) => {
        const m = pieceSnappedSchema.safeParse(raw);
        if (!m.success) return;
        store().applySnapped(m.data.groupId, m.data.pieceIds, m.data.x, m.data.y, m.data.by, m.data.points);
        // Everyone's snaps are heard; other players' a little quieter.
        playSound("snap", m.data.by === youId ? 1 : 0.35);
      }),
      channel.on(E.PiecePlaced, (raw) => {
        const m = piecePlacedSchema.safeParse(raw);
        if (!m.success) return;
        const wasFinished = store().finishedAt !== null;
        store().applyPlaced(m.data.pieceId, m.data.by, m.data.points, m.data.multiplier);
        if (!wasFinished && store().finishedAt !== null) playSound("complete");
        else playSound("placed", m.data.by === youId ? 1 : 0.35);
        if (m.data.by === youId) vibrate();
      }),
      channel.on(E.PieceRotated, (raw) => {
        const m = pieceRotatedSchema.safeParse(raw);
        if (m.success) store().applyRotated(m.data.pieceId, m.data.rotation, m.data.x, m.data.y);
      }),
      channel.on(E.Held, (raw) => {
        const m = pieceHeldSchema.safeParse(raw);
        if (m.success) store().setHeld(m.data.pieceId, m.data.by);
      }),
      channel.on(E.GrabDenied, (raw) => {
        const m = pieceGrabDeniedSchema.safeParse(raw);
        if (m.success) store().setDenied(m.data.pieceId, m.data.heldBy);
      }),
      channel.on(E.ScoreUpdate, (raw) => {
        const m = scoreUpdateSchema.safeParse(raw);
        if (!m.success) return;
        if (m.data.userId === youId) {
          const before = store().seats.find((s) => s.userId === youId)?.streak ?? 0;
          announceStreak(before, m.data.streak);
        }
        store().applyScore(m.data);
      }),
      channel.on(E.Seats, (raw) => {
        const m = jigsawSeatsSchema.safeParse(raw);
        if (m.success) store().setSeats(m.data.seats);
      }),
    ];
    // Ask for the full board: covers a refresh, a late join and a remount.
    void channel.sync();
    return () => offs.forEach((off) => off());
  }, [channel, youId]);

  const net = useMemo<BoardNet>(
    () => ({
      youId,
      grab: (pieceId) => channel.send(E.PieceGrab, { pieceId }),
      move: (pieceId, x, y) => channel.send(E.PieceMove, { pieceId, x, y }),
      drop: (pieceId, x, y) => channel.send(E.PieceDrop, { pieceId, x, y }),
      rotate: (pieceId, around) => channel.send(E.PieceRotate, { pieceId, around }),
    }),
    [channel, youId],
  );

  return { meta, error, net };
}

/** A small toast when your own streak (the ×1.5 bonus) starts or ends. */
function announceStreak(before: number, after: number) {
  const was = before >= JIGSAW_STREAK_FROM;
  const is = after >= JIGSAW_STREAK_FROM;
  if (!was && is) {
    playSound("streak");
    toast(`🔥 Streak! Placements now score ×${JIGSAW_STREAK_MULTIPLIER}`, { id: "streak", duration: 2500 });
  } else if (was && !is) {
    toast(`Streak over after ${before} placements`, { id: "streak", duration: 2500 });
  }
}
