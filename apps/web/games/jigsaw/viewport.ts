import type { Rect } from "@playroom/jigsaw-core";

/** The stage transform: board units × scale + offset = screen pixels. */
export type View = { scale: number; x: number; y: number };

export const MAX_SCALE = 4;

/** Shows all of `bounds` centred in a `width` × `height` area, with a small margin. */
export function fitView(bounds: Rect, width: number, height: number, margin = 16): View {
  const scale = Math.min(
    (width - margin * 2) / bounds.width,
    (height - margin * 2) / bounds.height,
  );
  return {
    scale,
    x: (width - bounds.width * scale) / 2 - bounds.x * scale,
    y: (height - bounds.height * scale) / 2 - bounds.y * scale,
  };
}

/** Zooms by `factor` keeping the board point under (px, py) on screen still. */
export function zoomAt(view: View, factor: number, px: number, py: number, minScale: number): View {
  const scale = Math.min(MAX_SCALE, Math.max(minScale, view.scale * factor));
  const bx = (px - view.x) / view.scale;
  const by = (py - view.y) / view.scale;
  return { scale, x: px - bx * scale, y: py - by * scale };
}
