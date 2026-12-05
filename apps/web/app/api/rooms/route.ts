import { createRoomSchema } from "@playroom/shared";
import { apiUserId, jsonError, parseBody } from "@/lib/api";
import { createRoom } from "@/lib/rooms";

/** Create a room: { gameSlug, settings } → { code }. */
export async function POST(request: Request) {
  const userId = await apiUserId();
  if (!userId) return jsonError(401, "Unauthorized");

  const body = await parseBody(request, createRoomSchema);
  if (!body.ok) return body.response;

  const result = await createRoom(userId, body.data.gameSlug, body.data.settings);
  if (!result.ok) return jsonError(result.status, result.error);
  return Response.json({ code: result.code }, { status: 201 });
}
