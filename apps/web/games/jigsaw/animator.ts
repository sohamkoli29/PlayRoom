import type Konva from "konva";
import type { Point } from "@playroom/jigsaw-core";

/** Time constant of the glide: a move is ~95% done after 3τ ≈ 100 ms. */
const TAU_MS = 33;

/**
 * Glides piece nodes towards their latest known position, so remote drags
 * (20 updates a second) and server snaps look smooth instead of jumping.
 * Konva nodes are moved directly; React never re-renders for this.
 */
export class NodeAnimator {
  private readonly targets = new Map<number, Point>();
  private frame: number | null = null;
  private last = 0;

  constructor(
    private readonly nodes: Map<number, Konva.Group>,
    private readonly onFrame: () => void,
  ) {}

  to(id: number, target: Point) {
    this.targets.set(id, { x: target.x, y: target.y });
    if (this.frame === null) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  /** Stop gliding a node (e.g. the local player just picked it up). */
  cancel(id: number) {
    this.targets.delete(id);
  }

  stop() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.targets.clear();
  }

  private tick = (now: number) => {
    const dt = Math.min(100, now - this.last);
    this.last = now;
    const alpha = 1 - Math.exp(-dt / TAU_MS);
    for (const [id, target] of this.targets) {
      const node = this.nodes.get(id);
      if (!node) {
        this.targets.delete(id);
        continue;
      }
      const x = node.x() + (target.x - node.x()) * alpha;
      const y = node.y() + (target.y - node.y()) * alpha;
      if (Math.abs(target.x - x) < 0.5 && Math.abs(target.y - y) < 0.5) {
        node.position(target);
        this.targets.delete(id);
      } else {
        node.position({ x, y });
      }
    }
    this.onFrame();
    this.frame = this.targets.size > 0 ? requestAnimationFrame(this.tick) : null;
  };
}
