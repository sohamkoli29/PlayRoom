import { livekitTokenRequestSchema, type LiveKitTokenResponse } from "@playroom/shared";
import { auth } from "@/lib/auth";
import { jsonError, parseBody } from "@/lib/api";
import { livekitConfigured, signLiveKitToken } from "@/lib/livekit";
import { checkMembership } from "@/lib/rooms";

export const dynamic = "force-dynamic";

/** LiveKit token for the room's call: signed-in members of a room that isn't finished. */
export async function POST(request: Request) {
  const session = await auth();
  const user = session?.user;
  if (!user?.id) return jsonError(401, "Unauthorized");

  const body = await parseBody(request, livekitTokenRequestSchema);
  if (!body.ok) return body.response;
  const { code } = body.data;

  const membership = await checkMembership(user.id, code);
  if (membership === "missing") return jsonError(404, "No room with that code", "not_found");
  if (membership === "not_member") return jsonError(403, "Join the room first", "not_member");
  if (membership === "finished") {
    return jsonError(410, "That game has already finished", "finished");
  }

  if (!livekitConfigured()) return jsonError(503, "Video isn't set up on this server");

  const token = await signLiveKitToken({
    userId: user.id,
    // Session name is already displayName ?? Google name (see lib/auth.ts).
    name: (user.name?.trim() || "Player").slice(0, 100),
    image: user.image && user.image.length <= 2048 ? user.image : null,
    roomCode: code,
  });
  return Response.json({ token } satisfies LiveKitTokenResponse, {
    headers: { "Cache-Control": "no-store" },
  });
}
