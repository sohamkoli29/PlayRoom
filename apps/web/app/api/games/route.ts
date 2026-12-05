import { prisma } from "@playroom/db";
import { apiUserId, jsonError } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Enabled games for the catalogue. */
export async function GET() {
  if (!(await apiUserId())) return jsonError(401, "Unauthorized");
  const games = await prisma.game.findMany({
    where: { enabled: true },
    orderBy: { name: "asc" },
    select: { slug: true, name: true, thumbnail: true, minPlayers: true, maxPlayers: true },
  });
  return Response.json({ games });
}
