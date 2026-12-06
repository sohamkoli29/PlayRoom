"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import Konva from "konva";
import { Shape } from "react-konva";
import { piecePath, tracePath, type PathCommand, type Piece, type Puzzle } from "@playroom/jigsaw-core";
import { SEAT_COLOURS } from "@playroom/shared";
import { useJigsawStore } from "@/store/jigsaw-store";
import { TURN_NODE } from "./piece-node";

/** The board's piece nodes, read when drawing (never during render). */
type Nodes = RefObject<Map<number, Konva.Group>>;

/** Where a piece is drawn right now (its node, mid-glide), else where the store has it. */
function drawnAt(nodes: Nodes | undefined, id: number, fallback: { x: number; y: number }) {
  const node = nodes?.current.get(id);
  return node ? node.position() : fallback;
}

/** The piece's current turn in degrees (mid-animation too), else the store's. */
function drawnRotation(nodes: Nodes | undefined, id: number): number {
  const turn = nodes?.current.get(id)?.findOne<Konva.Group>(`.${TURN_NODE}`);
  return turn ? turn.rotation() : (useJigsawStore.getState().rotations[id] ?? 0) * 90;
}

/** Moves the canvas to a piece's cell, turned around the cell's centre, so its path can be traced. */
function toPiece(ctx: Konva.Context, piece: Piece, at: { x: number; y: number }, degrees: number) {
  ctx.translate(at.x + piece.width / 2, at.y + piece.height / 2);
  if (degrees) ctx.rotate((degrees * Math.PI) / 180);
  ctx.translate(-piece.width / 2, -piece.height / 2);
}

/** A short glow along the outline of pieces that just snapped, joined or locked in. */
export function Glow({
  puzzle,
  ids,
  nodes,
  onDone,
}: {
  puzzle: Puzzle;
  ids: number[];
  nodes?: Nodes;
  onDone: () => void;
}) {
  const ref = useRef<Konva.Shape>(null);
  const paths = useMemo(
    () => ids.flatMap((id) => (puzzle.pieces[id] ? [{ piece: puzzle.pieces[id], path: piecePath(puzzle.pieces[id]) }] : [])),
    [ids, puzzle],
  );
  const positions = useJigsawStore((s) => s.positions);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const tween = new Konva.Tween({ node, duration: 0.7, opacity: 0, easing: Konva.Easings.EaseIn, onFinish: onDone });
    tween.play();
    return () => tween.destroy();
  }, [onDone]);

  return (
    <Shape
      ref={ref}
      stroke="#facc15"
      strokeWidth={4}
      strokeScaleEnabled={false}
      shadowColor="#fde047"
      shadowBlur={14}
      shadowOpacity={1}
      sceneFunc={(ctx, shape) => {
        ctx.beginPath();
        for (const { piece, path } of paths) {
          const at = drawnAt(nodes, piece.id, positions[piece.id] ?? piece);
          ctx.save();
          toPiece(ctx, piece, at, drawnRotation(nodes, piece.id));
          tracePath(ctx, path);
          ctx.restore();
        }
        ctx.strokeShape(shape);
      }}
    />
  );
}

/**
 * Multiplayer: a seat-coloured outline around every group someone else holds,
 * with a small name tag that stays the same size on screen at any zoom.
 */
export function HeldOutlines({ puzzle, nodes, youId }: { puzzle: Puzzle; nodes: Nodes; youId: string }) {
  const held = useJigsawStore((s) => s.held);
  const seats = useJigsawStore((s) => s.seats);
  const board = useJigsawStore((s) => s.board);
  const paths = useRef(new Map<number, PathCommand[]>());
  const pathOf = (id: number) => {
    let path = paths.current.get(id);
    if (!path) {
      path = piecePath(puzzle.pieces[id]!);
      paths.current.set(id, path);
    }
    return path;
  };

  const groups = Object.entries(held)
    .filter(([, by]) => by !== youId)
    .map(([pieceId, by]) => {
      const seat = seats.find((s) => s.userId === by);
      return {
        anchor: Number(pieceId),
        members: board?.groupMembers(Number(pieceId)) ?? [Number(pieceId)],
        colour: SEAT_COLOURS[seat?.colour ?? 0],
        name: seat?.name ?? "Player",
      };
    });

  return (
    <Shape
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(ctx, shape) => {
        const scale = shape.getStage()?.scaleX() ?? 1;
        for (const group of groups) {
          ctx.beginPath();
          for (const id of group.members) {
            const at = drawnAt(nodes, id, puzzle.pieces[id]!);
            ctx.save();
            toPiece(ctx, puzzle.pieces[id]!, at, drawnRotation(nodes, id));
            tracePath(ctx, pathOf(id));
            ctx.restore();
          }
          ctx.setAttr("strokeStyle", group.colour);
          ctx.setAttr("lineWidth", 4 / scale);
          ctx.stroke();

          // Name tag above the grabbed piece's top-left corner.
          const at = drawnAt(nodes, group.anchor, puzzle.pieces[group.anchor]!);
          const font = 12 / scale;
          const pad = 4 / scale;
          ctx.setAttr("font", `600 ${font}px system-ui, sans-serif`);
          const width = ctx.measureText(group.name).width + pad * 2;
          const height = font + pad * 2;
          ctx.setAttr("fillStyle", group.colour);
          ctx.fillRect(at.x, at.y - height - 2 / scale, width, height);
          ctx.setAttr("fillStyle", "#fff");
          ctx.setAttr("textBaseline", "top");
          ctx.fillText(group.name, at.x + pad, at.y - height - 2 / scale + pad);
        }
      }}
    />
  );
}
