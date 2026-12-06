"use client";

import { memo, useLayoutEffect, useMemo, useRef } from "react";
import type Konva from "konva";
import { Group, Image as KonvaImage, Shape, Text } from "react-konva";
import { SIDES, piecePath, tracePath, type Piece, type Side } from "@playroom/jigsaw-core";

export type PieceHandlers = {
  register: (id: number, node: Konva.Group | null) => void;
  onDragStart: (id: number) => void;
  onDragMove: (id: number) => void;
  onDragEnd: (id: number) => void;
};

type Props = {
  piece: Piece;
  image: HTMLImageElement;
  /** Board size, which the image is stretched to. */
  boardWidth: number;
  boardHeight: number;
  locked: boolean;
  debug: boolean;
  handlers: PieceHandlers;
};

/**
 * One piece: the full image offset to its cell, clipped to the piece outline.
 * It is cached to a bitmap after its first render, so dragging 300 pieces only
 * redraws bitmaps.
 */
export const PieceNode = memo(function PieceNode({
  piece,
  image,
  boardWidth,
  boardHeight,
  locked,
  debug,
  handlers,
}: Props) {
  const ref = useRef<Konva.Group>(null);
  const path = useMemo(() => piecePath(piece), [piece]);
  const size = Math.min(piece.width, piece.height);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    handlers.register(piece.id, node);
    return () => handlers.register(piece.id, null);
  }, [handlers, piece.id]);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    // A clipFunc doesn't shrink the node's client rect, so give the cache the
    // piece's own box; otherwise each cache would be the size of the image.
    const pad = 2;
    const b = piece.bounds;
    node.cache({ x: b.x - pad, y: b.y - pad, width: b.width + pad * 2, height: b.height + pad * 2, pixelRatio: 1 });
    return () => {
      node.clearCache();
    };
  }, [piece, image, debug, path]);

  return (
    // No x/y props: the board positions nodes itself (drags, glides and snaps),
    // starting from the store's position when the node registers.
    <Group
      ref={ref}
      // Lets devtools and browser tests find a piece: stage.findOne(".piece-12").
      name={`piece piece-${piece.id}`}
      draggable={!locked}
      listening={!locked}
      transformsEnabled="position"
      clipFunc={(ctx) => tracePath(ctx, path)}
      onDragStart={() => handlers.onDragStart(piece.id)}
      onDragMove={() => handlers.onDragMove(piece.id)}
      onDragEnd={() => handlers.onDragEnd(piece.id)}
      onMouseEnter={(e) => setCursor(e, "grab")}
      onMouseLeave={(e) => setCursor(e, "")}
    >
      <KonvaImage
        image={image}
        x={-piece.x}
        y={-piece.y}
        width={boardWidth}
        height={boardHeight}
        perfectDrawEnabled={false}
      />
      <Shape
        listening={false}
        stroke="rgba(0, 0, 0, 0.45)"
        strokeWidth={Math.max(1.5, size * 0.012)}
        perfectDrawEnabled={false}
        sceneFunc={(ctx, shape) => {
          ctx.beginPath();
          tracePath(ctx, path);
          ctx.strokeShape(shape);
        }}
      />
      {debug && <DebugMarks piece={piece} size={size} />}
    </Group>
  );
});

function setCursor(e: Konva.KonvaEventObject<MouseEvent>, cursor: string) {
  const container = e.target.getStage()?.container();
  if (container) container.style.cursor = cursor;
}

const SIDE_OFFSET: Record<Side, (w: number, h: number, inset: number) => [number, number]> = {
  top: (w, _h, inset) => [w / 2, inset],
  right: (w, h, inset) => [w - inset, h / 2],
  bottom: (w, h, inset) => [w / 2, h - inset],
  left: (_w, h, inset) => [inset, h / 2],
};

/** Piece id in the middle, and each side's tab (+) or blank (−) next to it. */
function DebugMarks({ piece, size }: { piece: Piece; size: number }) {
  const font = size * 0.3;
  return (
    <>
      <Text
        text={String(piece.id)}
        x={0}
        y={piece.height / 2 - font / 2}
        width={piece.width}
        align="center"
        fontSize={font}
        fontStyle="bold"
        fill="#fff"
        stroke="#000"
        strokeWidth={font * 0.06}
        listening={false}
      />
      {SIDES.map((side) => {
        const edge = piece.edges[side];
        const label = edge.kind === "flat" ? "▬" : edge.tab === 1 ? "+" : "−";
        const color = edge.kind === "flat" ? "#64748b" : edge.tab === 1 ? "#16a34a" : "#dc2626";
        const [cx, cy] = SIDE_OFFSET[side](piece.width, piece.height, size * 0.14);
        const s = font * 0.8;
        return (
          <Text
            key={side}
            text={label}
            x={cx - s}
            y={cy - s / 2}
            width={s * 2}
            align="center"
            fontSize={s}
            fontStyle="bold"
            fill={color}
            listening={false}
          />
        );
      })}
    </>
  );
}
