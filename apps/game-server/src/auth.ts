import { jwtVerify } from "jose";
import {
  SOCKET_TOKEN_AUDIENCE,
  SOCKET_TOKEN_ISSUER,
  socketTokenClaimsSchema,
} from "@playroom/shared";
import type { AppSocket } from "./types.ts";

type Next = (error?: Error) => void;

function unauthorized(reason: string): Error {
  // `data` reaches the client in its connect_error event.
  return Object.assign(new Error("unauthorized"), { data: { reason } });
}

/**
 * Socket.IO middleware: the handshake must carry `auth: { token }`, a JWT that
 * apps/web signed with the shared GAME_SERVER_SECRET (HS256, 5-minute expiry).
 */
export function socketAuth(secret: string) {
  const key = new TextEncoder().encode(secret);

  return async (socket: AppSocket, next: Next) => {
    const token: unknown = socket.handshake.auth?.token;
    if (typeof token !== "string" || token.length === 0 || token.length > 4096) {
      return next(unauthorized("missing_token"));
    }
    try {
      const { payload } = await jwtVerify(token, key, {
        algorithms: ["HS256"],
        issuer: SOCKET_TOKEN_ISSUER,
        audience: SOCKET_TOKEN_AUDIENCE,
        requiredClaims: ["exp"],
      });
      const claims = socketTokenClaimsSchema.safeParse(payload);
      if (!claims.success) return next(unauthorized("bad_claims"));
      socket.data = claims.data;
      next();
    } catch {
      next(unauthorized("invalid_token"));
    }
  };
}
