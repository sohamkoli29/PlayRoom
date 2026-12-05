import { z } from "zod";
import { roomCodeSchema } from "./room.ts";

// ---------- LiveKit token (POST /api/livekit-token) ----------

export const LIVEKIT_TOKEN_TTL_SECONDS = 2 * 60 * 60;

export const livekitTokenRequestSchema = z.object({ code: roomCodeSchema });
export type LiveKitTokenRequest = z.input<typeof livekitTokenRequestSchema>;
export type LiveKitTokenResponse = { token: string };

/** One LiveKit room per PlayRoom room. */
export function livekitRoomName(code: string): string {
  return `playroom-${code}`;
}

/** JSON the token puts in participant.metadata, so tiles can show the Google avatar. */
export const callParticipantMetadataSchema = z.object({
  image: z.string().max(2048).nullable(),
});
export type CallParticipantMetadata = z.infer<typeof callParticipantMetadataSchema>;

/** Parses participant.metadata; anything unexpected becomes "no avatar". */
export function parseCallMetadata(raw: string | undefined): CallParticipantMetadata {
  if (!raw) return { image: null };
  try {
    const parsed = callParticipantMetadataSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : { image: null };
  } catch {
    return { image: null };
  }
}
