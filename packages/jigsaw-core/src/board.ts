import { rotateVector, rotatedOffset, toRotation } from "./rotation.ts";
import { findJoinableNeighbours, isNearCorrect, snapToleranceFor } from "./snap.ts";
import type { Point, Puzzle, Rotation } from "./types.ts";

/** What a drop did. `placed` can follow a join when the joined group lands on its spot. */
export type DropOutcome = {
  /** Set when groups merged: the merged group, with `pieceIds[groupId]` at `at`. */
  joined: { groupId: number; pieceIds: number[]; at: Point } | null;
  /** Pieces that just locked into their true spot (empty if none). */
  placed: number[];
  /** The dropped group's id after the drop. */
  groupId: number;
};

/** One piece in a snapshot: position, group, whether it's placed, and its turn (0 if absent). */
export type BoardPiece = { id: number; x: number; y: number; g: number; placed: boolean; r?: Rotation };

/** Turn a group around its own centre, or around one piece (the one being dragged). */
export type RotatePivot = "group" | "piece";

/**
 * The rules of one board: positions, groups (a union-find over piece ids) and
 * placed pieces. The game server runs it as the authority; the single-player
 * sandbox runs the same code locally, and multiplayer clients use it to apply
 * the server's decisions. Every member of a group always sits at its true
 * offset from the others (turned with the group), so a group moves by one delta.
 *
 * Rotation: each piece has a quarter-turn count, the same for a whole group.
 * Positions stay the unturned cell's top-left; a turn is around the cell's
 * centre. Only unturned pieces (rotation 0) can be placed.
 */
export class Board {
  readonly puzzle: Puzzle;
  readonly tolerance: number;
  private readonly pos: Point[];
  private readonly parent: number[];
  private readonly members = new Map<number, number[]>();
  private readonly placedFlags: boolean[];
  private readonly rot: Rotation[];
  private placedTotal = 0;

  constructor(puzzle: Puzzle) {
    this.puzzle = puzzle;
    this.tolerance = snapToleranceFor(puzzle);
    this.pos = puzzle.pieces.map((p) => ({ ...p.start }));
    this.rot = puzzle.pieces.map((p) => (puzzle.rotation ? p.startRotation : 0));
    this.parent = puzzle.pieces.map((p) => p.id);
    this.placedFlags = puzzle.pieces.map(() => false);
    for (const p of puzzle.pieces) this.members.set(p.id, [p.id]);
  }

  get size() {
    return this.puzzle.pieces.length;
  }
  get placedCount() {
    return this.placedTotal;
  }
  get complete() {
    return this.placedTotal === this.size;
  }

  has(pieceId: number) {
    return Number.isInteger(pieceId) && pieceId >= 0 && pieceId < this.size;
  }
  position(pieceId: number): Point {
    const p = this.pos[pieceId]!;
    return { x: p.x, y: p.y };
  }
  positions(): Point[] {
    return this.pos.map((p) => ({ x: p.x, y: p.y }));
  }
  isPlaced(pieceId: number) {
    return this.placedFlags[pieceId] ?? false;
  }
  placedList(): boolean[] {
    return this.placedFlags.slice();
  }
  rotation(pieceId: number): Rotation {
    return this.rot[pieceId] ?? 0;
  }
  rotations(): Rotation[] {
    return this.rot.slice();
  }

  /** The group id (union-find root) of a piece. */
  groupOf(pieceId: number): number {
    let root = pieceId;
    while (this.parent[root] !== root) root = this.parent[root]!;
    // Path compression.
    let at = pieceId;
    while (this.parent[at] !== root) {
      const next = this.parent[at]!;
      this.parent[at] = root;
      at = next;
    }
    return root;
  }
  /** Every piece that moves with `pieceId`, including itself. */
  groupMembers(pieceId: number): number[] {
    return (this.members.get(this.groupOf(pieceId)) ?? [pieceId]).slice();
  }

  /** Moves `pieceId`'s whole group so that `pieceId` is at (x, y). Placed pieces don't move. */
  moveTo(pieceId: number, x: number, y: number): number[] {
    if (!this.has(pieceId) || this.placedFlags[pieceId]) return [];
    const from = this.pos[pieceId]!;
    const ids = this.groupMembers(pieceId);
    this.shift(ids, x - from.x, y - from.y);
    return ids;
  }

  /**
   * Turns `pieceId`'s group a quarter turn clockwise, around the group's centre
   * (or around `pieceId` itself, so a dragged piece stays under the finger).
   * Returns the moved ids, or null if it can't turn (placed or rotation off).
   */
  rotate(pieceId: number, pivot: RotatePivot = "group"): number[] | null {
    if (!this.puzzle.rotation || !this.has(pieceId) || this.placedFlags[pieceId]) return null;
    const ids = this.groupMembers(pieceId);
    // Each piece turns around its own centre (two-cell weave pieces are bigger).
    const half = (id: number) => ({ x: this.puzzle.pieces[id]!.width / 2, y: this.puzzle.pieces[id]!.height / 2 });
    const centre = (id: number) => ({ x: this.pos[id]!.x + half(id).x, y: this.pos[id]!.y + half(id).y });
    let around: Point;
    if (pivot === "piece") {
      around = centre(pieceId);
    } else {
      // The centre of the group's cells' bounding box.
      const cs = ids.map(centre);
      const xs = cs.map((c) => c.x);
      const ys = cs.map((c) => c.y);
      around = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    }
    for (const id of ids) {
      const c = centre(id);
      const v = rotateVector({ x: c.x - around.x, y: c.y - around.y }, 1);
      this.pos[id] = { x: around.x + v.x - half(id).x, y: around.y + v.y - half(id).y };
      this.rot[id] = toRotation(this.rot[id]! + 1);
    }
    return ids;
  }

  /** Applies a turn the server decided: the group gets `rotation`, with `pieceId` at `at`. */
  applyRotation(pieceId: number, rotation: Rotation, at: Point) {
    if (!this.has(pieceId) || this.placedFlags[pieceId]) return;
    for (const id of this.groupMembers(pieceId)) if (!this.placedFlags[id]) this.rot[id] = rotation;
    this.alignGroup(pieceId, at);
  }

  /**
   * A drop at (x, y), in the doc's order: (a) near its true spot → the group snaps
   * in and locks; (b) else lined up with a true neighbour → the groups join
   * (and lock too if that lands them on their spot); (c) else it just moves.
   * `canJoin(groupId)` lets the server keep groups someone else holds out of a join.
   */
  drop(pieceId: number, x: number, y: number, canJoin: (groupId: number) => boolean = () => true): DropOutcome {
    if (!this.has(pieceId) || this.placedFlags[pieceId]) {
      return { joined: null, placed: [], groupId: this.has(pieceId) ? this.groupOf(pieceId) : pieceId };
    }
    this.moveTo(pieceId, x, y);

    const placedNow = this.placeIfNear(pieceId);
    if (placedNow.length > 0) return { joined: null, placed: placedNow, groupId: this.groupOf(pieceId) };

    let joined = false;
    for (;;) {
      const group = this.groupMembers(pieceId);
      const join = findJoinableNeighbours(this.puzzle, group, this.pos, this.tolerance, this.rot).find(
        (j) => !this.placedFlags[j.neighbourId] && canJoin(this.groupOf(j.neighbourId)),
      );
      if (!join) break;
      // Nudge the moving group onto the neighbour so the seam closes exactly.
      this.shift(group, join.dx, join.dy);
      this.union(pieceId, join.neighbourId);
      joined = true;
    }
    const groupId = this.groupOf(pieceId);
    const joinInfo = joined
      ? { groupId, pieceIds: this.groupMembers(groupId), at: this.position(groupId) }
      : null;
    return { joined: joinInfo, placed: joined ? this.placeIfNear(pieceId) : [], groupId };
  }

  /** Applies a join the server decided: `pieceIds` become one group, `groupId` at `at`. */
  applyJoin(groupId: number, pieceIds: readonly number[], at: Point) {
    if (!this.has(groupId)) return;
    for (const id of pieceIds) if (this.has(id)) this.union(groupId, id, groupId);
    // Joins only happen between groups turned the same way; keep that true here.
    const r = this.rot[groupId]!;
    for (const id of this.groupMembers(groupId)) if (!this.placedFlags[id]) this.rot[id] = r;
    this.alignGroup(groupId, at);
  }

  /** Applies a placement the server decided. */
  applyPlaced(pieceId: number) {
    if (!this.has(pieceId) || this.placedFlags[pieceId]) return;
    const piece = this.puzzle.pieces[pieceId]!;
    this.pos[pieceId] = { x: piece.x, y: piece.y };
    this.rot[pieceId] = 0;
    this.placedFlags[pieceId] = true;
    this.placedTotal++;
  }

  snapshot(): Required<BoardPiece>[] {
    return this.pos.map((p, id) => ({
      id,
      x: p.x,
      y: p.y,
      g: this.groupOf(id),
      placed: this.placedFlags[id]!,
      r: this.rot[id]!,
    }));
  }

  /** Replaces the whole board with a snapshot (from the server, or a saved one). */
  restore(pieces: readonly BoardPiece[]) {
    if (pieces.length !== this.size) throw new Error("Snapshot doesn't match this puzzle");
    this.members.clear();
    this.placedTotal = 0;
    for (const p of pieces) {
      if (!this.has(p.id) || !this.has(p.g)) throw new Error("Snapshot doesn't match this puzzle");
      this.pos[p.id] = { x: p.x, y: p.y };
      this.parent[p.id] = p.g;
      this.placedFlags[p.id] = p.placed;
      this.rot[p.id] = p.placed ? 0 : toRotation(p.r ?? 0);
      if (p.placed) this.placedTotal++;
    }
    for (const p of pieces) {
      // Group ids must be their own root.
      this.parent[p.g] = p.g;
    }
    for (const p of pieces) {
      const root = this.groupOf(p.id);
      const list = this.members.get(root) ?? [];
      list.push(p.id);
      this.members.set(root, list);
    }
  }

  private placeIfNear(pieceId: number): number[] {
    const at = this.pos[pieceId]!;
    // A turned piece never locks in, however close it is.
    if (this.rot[pieceId] !== 0) return [];
    if (!isNearCorrect(this.puzzle.pieces[pieceId]!, at.x, at.y, this.tolerance)) return [];
    const ids = this.groupMembers(pieceId);
    for (const id of ids) this.applyPlaced(id);
    return ids;
  }

  /** Puts every member at its true (turned) offset from `anchorId`, which goes to `at`. */
  private alignGroup(anchorId: number, at: Point) {
    const anchor = this.puzzle.pieces[anchorId]!;
    const r = this.rot[anchorId]!;
    for (const id of this.groupMembers(anchorId)) {
      if (this.placedFlags[id]) continue;
      const p = this.puzzle.pieces[id]!;
      const v = rotatedOffset(anchor, p, r);
      this.pos[id] = { x: at.x + v.x, y: at.y + v.y };
    }
  }

  private shift(ids: readonly number[], dx: number, dy: number) {
    for (const id of ids) {
      if (this.placedFlags[id]) continue;
      const p = this.pos[id]!;
      this.pos[id] = { x: p.x + dx, y: p.y + dy };
    }
  }

  /**
   * Joins two groups. The bigger one keeps its id unless `keep` names the root
   * to keep (clients use the id the server chose).
   */
  private union(a: number, b: number, keep?: number) {
    const ra = this.groupOf(a);
    const rb = this.groupOf(b);
    if (ra === rb) return;
    const sa = this.members.get(ra) ?? [ra];
    const sb = this.members.get(rb) ?? [rb];
    let root = sa.length >= sb.length ? ra : rb;
    if (keep !== undefined && (keep === ra || keep === rb)) root = keep;
    const child = root === ra ? rb : ra;
    this.parent[child] = root;
    this.members.set(root, [...(this.members.get(root) ?? []), ...(this.members.get(child) ?? [])]);
    this.members.delete(child);
  }
}
