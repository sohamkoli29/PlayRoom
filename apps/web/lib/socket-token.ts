import { SignJWT } from "jose";
import {
  SOCKET_TOKEN_AUDIENCE,
  SOCKET_TOKEN_ISSUER,
  SOCKET_TOKEN_TTL_SECONDS,
  type SocketTokenClaims,
} from "@playroom/shared";

/** Signs the short-lived JWT the game server checks on every Socket.IO handshake. */
export async function signSocketToken(claims: SocketTokenClaims): Promise<string> {
  const secret = process.env.GAME_SERVER_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("GAME_SERVER_SECRET is missing or shorter than 32 characters");
  }
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.userId)
    .setIssuer(SOCKET_TOKEN_ISSUER)
    .setAudience(SOCKET_TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SOCKET_TOKEN_TTL_SECONDS}s`)
    .sign(new TextEncoder().encode(secret));
}
