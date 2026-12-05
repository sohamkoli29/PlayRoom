import "server-only";
import { AccessToken } from "livekit-server-sdk";
import {
  LIVEKIT_TOKEN_TTL_SECONDS,
  livekitRoomName,
  type CallParticipantMetadata,
} from "@playroom/shared";

type CallTokenInput = {
  userId: string;
  name: string;
  image: string | null;
  roomCode: string;
};

/** True when the server has everything it needs to sign LiveKit tokens. */
export function livekitConfigured(): boolean {
  return Boolean(
    process.env.LIVEKIT_API_KEY &&
      process.env.LIVEKIT_API_SECRET &&
      process.env.NEXT_PUBLIC_LIVEKIT_URL,
  );
}

/** Signs a 2-hour LiveKit token for room `playroom-<code>`. The API secret never leaves the server. */
export async function signLiveKitToken({ userId, name, image, roomCode }: CallTokenInput) {
  const metadata: CallParticipantMetadata = { image };
  const token = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, {
    identity: userId,
    name,
    metadata: JSON.stringify(metadata),
    ttl: LIVEKIT_TOKEN_TTL_SECONDS,
  });
  token.addGrant({
    room: livekitRoomName(roomCode),
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
  });
  return token.toJwt();
}
