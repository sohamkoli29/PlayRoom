import { z } from "zod";
import { KNOB_STYLES, CUT_STYLES } from "./jigsaw.ts";

// Payloads of the jigsaw's Socket.IO events (doc: "Socket.IO events (jigsaw)").
// Event names are in events.ts (JigsawEvents). Positions are a piece's cell
// top-left in board units (image pixels), the same as jigsaw-core's.

/** Client piece:move messages the server accepts per player per second. */
export const JIGSAW_MOVES_PER_SEC = 20;
/** The server batches piece:moved broadcasts on this tick. */
export const JIGSAW_MOVE_TICK_MS = 50;
/** A grabbed group is released after this long with no moves. */
export const JIGSAW_LOCK_IDLE_MS = 10_000;
/** piece:rotate messages the server accepts per player per second. */
export const JIGSAW_ROTATES_PER_SEC = 8;
/** Seat colours, one per player in a room of up to 8. */
export const SEAT_COLOURS = [
  "#ef4444", // red
  "#3b82f6", // blue
  "#22c55e", // green
  "#f59e0b", // amber
  "#a855f7", // purple
  "#ec4899", // pink
  "#14b8a6", // teal
  "#f97316", // orange
] as const;

/** Points table (doc: "Game 1: Co-op Jigsaw → Points"). The server alone applies it. */
export const JIGSAW_POINTS = {
  placed: 10,
  edgeBonus: 5,
  /** Instead of the edge bonus, not as well. */
  cornerBonus: 15,
  join: 5,
  finished: 50,
} as const;
/** A streak continues while each placement comes within this long of the player's previous one. */
export const JIGSAW_STREAK_WINDOW_MS = 30_000;
/** From this placement in a streak onward, placement points get the multiplier. */
export const JIGSAW_STREAK_FROM = 3;
export const JIGSAW_STREAK_MULTIPLIER = 1.5;

const pieceId = z.number().int().nonnegative().max(9_999);
// Generous bound: nothing legitimate is ever this far off the board.
const coord = z.number().finite().min(-1e6).max(1e6);

// ---------- client → server ----------

export const pieceGrabSchema = z.object({ pieceId });
export type PieceGrabPayload = z.infer<typeof pieceGrabSchema>;

export const pieceMoveSchema = z.object({ pieceId, x: coord, y: coord });
export type PieceMovePayload = z.infer<typeof pieceMoveSchema>;

export const pieceDropSchema = z.object({ pieceId, x: coord, y: coord });
export type PieceDropPayload = z.infer<typeof pieceDropSchema>;

/** Quarter turns clockwise: 0, 90°, 180°, 270°. */
export const rotationSchema = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);

/**
 * Not in the doc (Milestone 10, rotation on): turn the piece's group a quarter
 * turn clockwise, around the group's centre, or around this piece while it is
 * being dragged (so it stays under the finger). Allowed if nobody else holds it.
 */
export const pieceRotateSchema = z.object({ pieceId, around: z.enum(["group", "piece"]).default("group") });
export type PieceRotatePayload = z.input<typeof pieceRotateSchema>;

// ---------- server → client ----------

/** A piece (and the group it belongs to) moved; `pieceId` is at (x, y). */
export const pieceMovedSchema = z.object({ pieceId, x: z.number(), y: z.number(), by: z.string() });
export type PieceMovedPayload = z.infer<typeof pieceMovedSchema>;

/**
 * Two or more groups joined. `pieceIds` is the whole merged group, `groupId` its
 * id, and the piece with id `groupId` is at (x, y); every other member sits at its
 * true offset from it.
 */
export const pieceSnappedSchema = z.object({
  groupId: pieceId,
  pieceIds: z.array(pieceId),
  x: z.number(),
  y: z.number(),
  by: z.string(),
  points: z.number().int().nonnegative(),
});
export type PieceSnappedPayload = z.infer<typeof pieceSnappedSchema>;

/**
 * A piece is locked in its correct spot. `points` went to `by`; `multiplier` is
 * 1.5 when a streak boosted them (not in the doc).
 */
export const piecePlacedSchema = z.object({
  pieceId,
  by: z.string(),
  points: z.number().int().nonnegative(),
  multiplier: z.number().positive().default(1),
});
export type PiecePlacedPayload = z.infer<typeof piecePlacedSchema>;

/**
 * Not in the doc (Milestone 10): a group turned. Its pieces now have `rotation`,
 * `pieceId` is at (x, y), and every other member sits at its turned offset.
 */
export const pieceRotatedSchema = z.object({
  pieceId,
  rotation: rotationSchema,
  x: z.number(),
  y: z.number(),
  by: z.string(),
});
export type PieceRotatedPayload = z.infer<typeof pieceRotatedSchema>;

/** Not in the doc: the server's answer to a piece:grab it refused. */
export const pieceGrabDeniedSchema = z.object({
  pieceId,
  /** Who holds the group, or null when it is already placed. */
  heldBy: z.string().nullable(),
});
export type PieceGrabDeniedPayload = z.infer<typeof pieceGrabDeniedSchema>;

/**
 * Not in the doc: who holds a group, so everyone can draw the holder's outline.
 * `pieceId` is the piece that was grabbed; `by` is null when the lock is released.
 */
export const pieceHeldSchema = z.object({ pieceId, by: z.string().nullable() });
export type PieceHeldPayload = z.infer<typeof pieceHeldSchema>;

export const jigsawSeatSchema = z.object({
  userId: z.string(),
  name: z.string(),
  /** Index into SEAT_COLOURS. */
  colour: z.number().int().min(0).max(SEAT_COLOURS.length - 1),
  placed: z.number().int().nonnegative(),
  // Milestone 9: live scores, so a late joiner or a refresh gets them too.
  score: z.number().int().nonnegative(),
  /** Placements in the current streak (0 when none). */
  streak: z.number().int().nonnegative(),
  bestStreak: z.number().int().nonnegative(),
});
export type JigsawSeat = z.infer<typeof jigsawSeatSchema>;

/** score:update: a player's score or streak changed. */
export const scoreUpdateSchema = z.object({
  userId: z.string(),
  score: z.number().int().nonnegative(),
  streak: z.number().int().nonnegative(),
  bestStreak: z.number().int().nonnegative(),
});
export type ScoreUpdatePayload = z.infer<typeof scoreUpdateSchema>;

/** Not in the doc: seats changed (someone joined mid-game). */
export const jigsawSeatsSchema = z.object({ seats: z.array(jigsawSeatSchema) });
export type JigsawSeatsPayload = z.infer<typeof jigsawSeatsSchema>;

/** One piece in a full snapshot. `g` is its group id; placed pieces are at their true spot. */
export const jigsawPieceStateSchema = z.object({
  id: pieceId,
  x: z.number(),
  y: z.number(),
  g: pieceId,
  placed: z.boolean(),
  /** Quarter turns (Milestone 10); 0 when rotation is off. */
  r: rotationSchema.default(0),
});
export type JigsawPieceState = z.infer<typeof jigsawPieceStateSchema>;

/**
 * jigsaw:init (to the room when the game starts) and jigsaw:state (the same
 * snapshot, to one player on a late join, reconnect or refresh). The client cuts
 * the puzzle itself from seed + grid inputs, then applies `pieces`.
 */
export const jigsawStateSchema = z.object({
  seed: z.number().int().nonnegative(),
  cols: z.number().int().positive(),
  rows: z.number().int().positive(),
  pieceCount: z.number().int().positive(),
  knobStyle: z.enum(KNOB_STYLES),
  knobsPerEdge: z.union([z.literal(1), z.literal(2)]),
  cutStyle: z.enum(CUT_STYLES),
  /** Milestone 10: pieces start turned and must be turned back to place. */
  rotation: z.boolean().default(false),
  imageUrl: z.string(),
  imageWidth: z.number().int().positive(),
  imageHeight: z.number().int().positive(),
  ghostImage: z.boolean(),
  /** Time since the game started, when this was sent. */
  elapsedMs: z.number().int().nonnegative(),
  /** Time left when this was sent, or null with no time limit. */
  remainingMs: z.number().int().nonnegative().nullable(),
  pieces: z.array(jigsawPieceStateSchema),
  held: z.array(pieceHeldSchema.extend({ by: z.string() })),
  seats: z.array(jigsawSeatSchema),
});
export type JigsawStatePayload = z.infer<typeof jigsawStateSchema>;
