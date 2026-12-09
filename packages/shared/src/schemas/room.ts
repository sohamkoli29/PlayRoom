import { z } from "zod";
import { ROOM_CODE_LENGTH, isValidRoomCode, normalizeRoomCode } from "../room-code.ts";
import { clickRaceSettingsSchema } from "./click-race.ts";
import { jigsawSettingsSchema } from "./jigsaw.ts";
import { missingWordSettingsSchema } from "../games/missing-word/index.ts";
// pnpm new-game: imports go above this line

/** Accepts "k7qx4m" or " K7Q-X4M " and normalises to "K7QX4M". */
export const roomCodeSchema = z
  .string()
  .transform(normalizeRoomCode)
  .refine(
    isValidRoomCode,
    `Room codes are ${ROOM_CODE_LENGTH} letters and numbers (no 0, O, 1 or I)`,
  );

export const gameSlugSchema = z.string().trim().min(1).max(40);

/** Settings schema per game slug; each fills in its own defaults. */
export const gameSettingsSchemas = {
  jigsaw: jigsawSettingsSchema,
  "click-race": clickRaceSettingsSchema,
  "missing-word": missingWordSettingsSchema,
  // pnpm new-game: entries go above this line
} as const satisfies Record<string, z.ZodType>;

export type KnownGameSlug = keyof typeof gameSettingsSchemas;

export function isKnownGameSlug(slug: string): slug is KnownGameSlug {
  return Object.hasOwn(gameSettingsSchemas, slug);
}

// POST /api/rooms
export const createRoomSchema = z.object({
  gameSlug: gameSlugSchema,
  // Validated per game by gameSettingsSchemas once the slug is known.
  settings: z.record(z.string(), z.unknown()).default({}),
});
export type CreateRoomInput = z.input<typeof createRoomSchema>;

// POST /api/rooms/join
export const joinRoomSchema = z.object({ code: roomCodeSchema });
export type JoinRoomInput = z.input<typeof joinRoomSchema>;

export const roomStatusSchema = z.enum(["LOBBY", "PLAYING", "FINISHED"]);
export type RoomStatusValue = z.infer<typeof roomStatusSchema>;

/** Machine-readable reasons a join can fail, so the UI can show the right message. */
export type JoinErrorCode = "invalid_code" | "not_found" | "full" | "finished";

export type RoomPlayerInfo = { id: string; name: string; image: string | null; isHost: boolean };

/** Response of GET /api/rooms/[code] (members only). */
export type RoomInfo = {
  code: string;
  status: RoomStatusValue;
  game: { slug: string; name: string; minPlayers: number; maxPlayers: number };
  hostId: string;
  players: RoomPlayerInfo[];
  settings: Record<string, unknown>;
  createdAt: string;
};

/** Shape of every API error body. */
export type ApiError = { error: string; code?: JoinErrorCode | "not_member" };
