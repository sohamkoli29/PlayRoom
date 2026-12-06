import { prisma } from "@playroom/db";
import { uploadSignRequestSchema, type UploadSignResponse } from "@playroom/shared";
import { apiUserId, jsonError, parseBody } from "@/lib/api";
import { cloudinaryConfigured, signTempUpload } from "@/lib/cloudinary";

export const dynamic = "force-dynamic";

/**
 * POST /api/uploads/sign { code } → a signed Cloudinary upload for one temporary
 * gallery photo. Only the host of a room that is in its lobby gets one.
 */
export async function POST(request: Request) {
  const userId = await apiUserId();
  if (!userId) return jsonError(401, "Unauthorized");

  const body = await parseBody(request, uploadSignRequestSchema);
  if (!body.ok) return body.response;
  const { code } = body.data;

  const room = await prisma.room.findUnique({
    where: { code },
    select: { hostId: true, status: true, game: { select: { slug: true } } },
  });
  if (!room) return jsonError(404, "No room with that code", "not_found");
  if (room.hostId !== userId) return jsonError(403, "Only the host can upload a photo");
  if (room.status !== "LOBBY") return jsonError(409, "Photos can only be changed in the lobby");
  if (room.game.slug !== "jigsaw") return jsonError(400, "This game doesn't use photos");

  if (!cloudinaryConfigured()) return jsonError(503, "Photo uploads aren't set up on this server");

  const signed = await signTempUpload(code);
  return Response.json(signed satisfies UploadSignResponse, { headers: { "Cache-Control": "no-store" } });
}
