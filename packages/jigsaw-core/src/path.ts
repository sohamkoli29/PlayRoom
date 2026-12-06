import type { PathCommand, Piece, Point } from "./types.ts";
import { SIDES } from "./types.ts";

/**
 * The piece's outline as path commands, relative to its cell's top-left
 * (so a node placed at the piece's position can draw it as is).
 */
export function piecePath(piece: Piece): PathCommand[] {
  const ox = piece.x;
  const oy = piece.y;
  const at = (p: Point) => ({ x: p.x - ox, y: p.y - oy });
  // Start where the top side starts: the cell's top-left, or its jittered corner.
  const top = piece.edges.top[0]!;
  const first = top.kind === "flat" ? top.from : top.reversed ? top.edge.to : top.edge.from;
  const commands: PathCommand[] = [{ type: "moveTo", ...at(first) }];
  const curve = (c1: Point, c2: Point, to: Point): PathCommand => {
    const a = at(c1);
    const b = at(c2);
    return { type: "bezierCurveTo", cp1x: a.x, cp1y: a.y, cp2x: b.x, cp2y: b.y, ...at(to) };
  };

  for (const edge of SIDES.flatMap((side) => piece.edges[side])) {
    if (edge.kind === "flat") {
      commands.push({ type: "lineTo", ...at(edge.to) });
      continue;
    }
    const { segments, from } = edge.edge;
    if (!edge.reversed) {
      for (const s of segments) commands.push(curve(s.c1, s.c2, s.to));
      continue;
    }
    // Walking a cubic backwards: swap its control points and end at its start.
    for (let i = segments.length - 1; i >= 0; i--) {
      const s = segments[i]!;
      const start = i === 0 ? from : segments[i - 1]!.to;
      commands.push(curve(s.c2, s.c1, start));
    }
  }
  commands.push({ type: "closePath" });
  return commands;
}

/** Anything with the canvas path methods: CanvasRenderingContext2D, Path2D, Konva's Context. */
export type PathSink = {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): void;
  closePath(): void;
};

/** Replays the commands on a canvas-like context, e.g. inside a Konva clipFunc. */
export function tracePath(sink: PathSink, commands: readonly PathCommand[]): void {
  for (const c of commands) {
    if (c.type === "moveTo") sink.moveTo(c.x, c.y);
    else if (c.type === "lineTo") sink.lineTo(c.x, c.y);
    else if (c.type === "bezierCurveTo") sink.bezierCurveTo(c.cp1x, c.cp1y, c.cp2x, c.cp2y, c.x, c.y);
    else sink.closePath();
  }
}

/** The commands as an SVG path `d` attribute. */
export function toSvgPath(commands: readonly PathCommand[], digits = 2): string {
  const n = (v: number) => String(Number(v.toFixed(digits)));
  return commands
    .map((c) => {
      if (c.type === "moveTo") return `M${n(c.x)} ${n(c.y)}`;
      if (c.type === "lineTo") return `L${n(c.x)} ${n(c.y)}`;
      if (c.type === "bezierCurveTo")
        return `C${n(c.cp1x)} ${n(c.cp1y)} ${n(c.cp2x)} ${n(c.cp2y)} ${n(c.x)} ${n(c.y)}`;
      return "Z";
    })
    .join(" ");
}
