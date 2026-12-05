import { socketTokenRequestSchema, type SocketTokenResponse } from "@playroom/shared";
import { auth } from "@/lib/auth";
import { jsonError, parseBody } from "@/lib/api";
import { checkMembership } from "@/lib/rooms";
import { signSocketToken } from "@/lib/socket-token";

export const dynamic = "force-dynamic";

/** Game-server token for one room: signed-in members of a room that isn't finished. */
export async function POST(request: Request) {
  const session = await auth();
  const user = session?.user;
  if (!user?.id) return jsonError(401, "Unauthorized");

  const body = await parseBody(request, socketTokenRequestSchema);
  if (!body.ok) return body.response;
  const { code } = body.data;

  const membership = await checkMembership(user.id, code);
  if (membership === "missing") return jsonError(404, "No room with that code", "not_found");
  if (membership === "not_member") return jsonError(403, "Join the room first", "not_member");
  if (membership === "finished") {
    return jsonError(410, "That game has already finished", "finished");
  }

  const token = await signSocketToken({
    userId: user.id,
    name: (user.name?.trim() || "Player").slice(0, 100),
    // Google avatar URLs are short; drop anything unusual rather than fail.
    image: user.image && user.image.length <= 2048 ? user.image : null,
    roomCode: code,
  });
  return Response.json({ token } satisfies SocketTokenResponse, {
    headers: { "Cache-Control": "no-store" },
  });
}
