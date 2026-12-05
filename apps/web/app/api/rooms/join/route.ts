import { joinRoomSchema } from "@playroom/shared";
import { apiUserId, jsonError, parseBody } from "@/lib/api";
import { joinRoom } from "@/lib/rooms";

/** Join by code: checks it exists, isn't full and isn't finished → { code }. */
export async function POST(request: Request) {
  const userId = await apiUserId();
  if (!userId) return jsonError(401, "Unauthorized");

  const body = await parseBody(request, joinRoomSchema);
  if (!body.ok) return body.response;

  const result = await joinRoom(userId, body.data.code);
  if (!result.ok) return jsonError(result.status, result.error, result.reason);
  return Response.json({ code: result.code });
}
