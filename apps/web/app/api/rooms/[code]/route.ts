import type { NextRequest } from "next/server";
import { roomCodeSchema } from "@playroom/shared";
import { apiUserId, jsonError } from "@/lib/api";
import { getRoomForMember } from "@/lib/rooms";

export const dynamic = "force-dynamic";

/** Room info for the lobby page. Members only. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/rooms/[code]">) {
  const userId = await apiUserId();
  if (!userId) return jsonError(401, "Unauthorized");

  const code = roomCodeSchema.safeParse((await ctx.params).code);
  if (!code.success) {
    return jsonError(400, code.error.issues[0]?.message ?? "Invalid room code", "invalid_code");
  }

  const room = await getRoomForMember(userId, code.data);
  if (room === "missing") return jsonError(404, "No room with that code", "not_found");
  if (room === "not_member") return jsonError(403, "Join the room first", "not_member");
  return Response.json(room);
}
