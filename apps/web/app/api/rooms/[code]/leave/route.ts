import type { NextRequest } from "next/server";
import { roomCodeSchema } from "@playroom/shared";
import { apiUserId, jsonError } from "@/lib/api";
import { leaveRoom } from "@/lib/rooms";

/** Leave a room: hands host on, or finishes the room if it's now empty. */
export async function POST(_request: NextRequest, ctx: RouteContext<"/api/rooms/[code]/leave">) {
  const userId = await apiUserId();
  if (!userId) return jsonError(401, "Unauthorized");

  const code = roomCodeSchema.safeParse((await ctx.params).code);
  if (!code.success) {
    return jsonError(400, code.error.issues[0]?.message ?? "Invalid room code", "invalid_code");
  }

  const result = await leaveRoom(userId, code.data);
  if (!result.ok) return jsonError(result.status, result.error);
  return Response.json({ ok: true });
}
