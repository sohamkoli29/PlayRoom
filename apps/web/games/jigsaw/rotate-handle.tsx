"use client";

import { forwardRef } from "react";
import type Konva from "konva";
import { Circle, Group, Path } from "react-konva";

/** Screen size of the handle, in pixels (the board scales it back at every zoom). */
const RADIUS = 16;
// A circular arrow (lucide "rotate-cw"), drawn in a 24 × 24 box.
const ARROW = "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8 M21 3v5h-5";

/**
 * The rotate handle (rotation on): a round button on the top-right corner of the
 * selected piece. Tap or click turns its group a quarter turn. The board moves
 * and scales it imperatively; it starts hidden.
 */
export const RotateHandle = forwardRef<Konva.Group, { onRotate: () => void }>(function RotateHandle(
  { onRotate },
  ref,
) {
  const press = (e: Konva.KonvaEventObject<Event>) => {
    // Don't start a pan or a piece drag under the handle.
    e.cancelBubble = true;
    onRotate();
  };
  return (
    <Group
      ref={ref}
      name="rotate-handle"
      visible={false}
      onClick={press}
      onTap={press}
      onMouseDown={(e) => (e.cancelBubble = true)}
      onTouchStart={(e) => (e.cancelBubble = true)}
      onMouseEnter={(e) => {
        const container = e.target.getStage()?.container();
        if (container) container.style.cursor = "pointer";
      }}
      onMouseLeave={(e) => {
        const container = e.target.getStage()?.container();
        if (container) container.style.cursor = "";
      }}
    >
      <Circle radius={RADIUS} fill="#0f172a" stroke="#fff" strokeWidth={2} shadowColor="black" shadowOpacity={0.25} shadowBlur={6} />
      <Path
        data={ARROW}
        x={-9}
        y={-9}
        scale={{ x: 0.75, y: 0.75 }}
        stroke="#fff"
        strokeWidth={2.4}
        lineCap="round"
        lineJoin="round"
        listening={false}
      />
    </Group>
  );
});
