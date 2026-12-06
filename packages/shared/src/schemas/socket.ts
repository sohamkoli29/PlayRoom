import { z } from "zod";
import { badgeIdSchema } from "../badges.ts";
import { roomCodeSchema, roomStatusSchema } from "./room.ts";

// ---------- Socket token (POST /api/socket-token → game-server handshake) ----------

export const SOCKET_TOKEN_ISSUER = "playroom-web";
export const SOCKET_TOKEN_AUDIENCE = "playroom-game-server";
export const SOCKET_TOKEN_TTL_SECONDS = 5 * 60;

export const socketTokenRequestSchema = z.object({ code: roomCodeSchema });
export type SocketTokenRequest = z.input<typeof socketTokenRequestSchema>;
export type SocketTokenResponse = { token: string };

/** Claims Vercel signs and the game server trusts (besides iss, aud, exp). */
export const socketTokenClaimsSchema = z.object({
  userId: z.string().min(1).max(64),
  name: z.string().min(1).max(100),
  image: z.string().max(2048).nullable(),
  roomCode: roomCodeSchema,
});
export type SocketTokenClaims = z.infer<typeof socketTokenClaimsSchema>;

// ---------- client → server ----------

export const roomJoinSchema = z.object({ code: roomCodeSchema });
export type RoomJoinPayload = z.input<typeof roomJoinSchema>;

export const playerReadySchema = z.object({ ready: z.boolean() });
export type PlayerReadyPayload = z.infer<typeof playerReadySchema>;

// room:settings is the game's own settings object, validated with that game's
// schema (gameSettingsSchemas[slug]); this only checks it's an object.
export const roomSettingsSchema = z.record(z.string(), z.unknown());
export type RoomSettingsPayload = z.infer<typeof roomSettingsSchema>;

export const CHAT_MAX_LENGTH = 300;
export const CHAT_RATE_LIMIT = { messages: 5, windowMs: 5_000 } as const;

export const chatSendSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Message is empty")
    .max(CHAT_MAX_LENGTH, `Messages are at most ${CHAT_MAX_LENGTH} characters`),
});
export type ChatSendPayload = z.input<typeof chatSendSchema>;

export const REACTION_EMOJIS = ["👍", "😂", "🎉", "❤️", "😮", "🔥"] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];
export const REACTION_RATE_LIMIT = { reactions: 10, windowMs: 5_000 } as const;

export const reactionSendSchema = z.object({ emoji: z.enum(REACTION_EMOJIS) });
export type ReactionSendPayload = z.infer<typeof reactionSendSchema>;

/** Reply to every client → server event (Socket.IO acknowledgement). */
export const ackSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type AckResponse = z.infer<typeof ackSchema>;

// ---------- server → client ----------

export const roomPlayerStateSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string().nullable(),
  online: z.boolean(),
  ready: z.boolean(),
});
export type RoomPlayerState = z.infer<typeof roomPlayerStateSchema>;

/** room:state: players are in join order (earliest first). */
export const roomStateSchema = z.object({
  code: roomCodeSchema,
  status: roomStatusSchema,
  hostId: z.string(),
  players: z.array(roomPlayerStateSchema),
  settings: z.record(z.string(), z.unknown()),
  /**
   * Last game's results while the results screen is up (status is back to LOBBY),
   * else null. The host's "Play again" (game:again) clears it.
   */
  results: z.lazy(() => gameOverSchema).nullable(),
  /** A one-off lobby message, e.g. the game server restarted mid-game (Milestone 8). */
  notice: z.string().nullable(),
  /**
   * A one-off message only the host acts on, e.g. "Pick a new photo or poster"
   * after a custom puzzle (Milestone 10). Cleared by the next settings change.
   */
  hostNotice: z.string().nullable().default(null),
});
export type RoomState = z.infer<typeof roomStateSchema>;

export const chatMessageSchema = z.object({
  id: z.string(),
  userId: z.string(),
  // Sender's name at send time, so messages still read well after they leave.
  name: z.string(),
  text: z.string(),
  at: z.number(), // epoch ms
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const reactionSchema = z.object({
  id: z.string(),
  userId: z.string(),
  emoji: z.enum(REACTION_EMOJIS),
});
export type Reaction = z.infer<typeof reactionSchema>;

export const playerLeftSchema = z.object({ userId: z.string() });
export type PlayerLeftPayload = z.infer<typeof playerLeftSchema>;

/**
 * game:over. Each score also carries the player's name and avatar, so the results
 * screen can show players who left mid-game (they're no longer in room:state).
 */
export const finalScoreSchema = z.object({
  userId: z.string(),
  name: z.string(),
  image: z.string().nullable(),
  score: z.number().int(),
  placed: z.number().int(),
  /** Longest streak this game (Milestone 9; 0 in games without streaks). */
  bestStreak: z.number().int().nonnegative().default(0),
  /** Badges won this game (Milestone 9). */
  badges: z.array(badgeIdSchema).default([]),
});
export type FinalScoreEntry = z.infer<typeof finalScoreSchema>;

export const gameOverSchema = z.object({
  scores: z.array(finalScoreSchema),
  durationSec: z.number().int().nonnegative(),
  /**
   * Jigsaw (Milestone 8): pieces each player placed, most first. Optional because
   * other games don't place anything.
   */
  placedBy: z.array(z.object({ userId: z.string(), placed: z.number().int().nonnegative() })).optional(),
  /** Why the game ended, when it wasn't the normal finish (e.g. the time ran out). */
  reason: z.enum(["completed", "time-up"]).optional(),
  /** Jigsaw (Milestone 9): the team result for the end screen. */
  jigsaw: z
    .object({
      piecesPlaced: z.number().int().nonnegative(),
      piecesTotal: z.number().int().positive(),
      /** Empty for an uploaded photo: it is deleted as the game ends. */
      imageUrl: z.string(),
    })
    .optional(),
});
export type GameOverPayload = z.infer<typeof gameOverSchema>;
