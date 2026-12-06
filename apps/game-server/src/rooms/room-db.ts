// Every Neon access the game server makes. Only durable, user-driven changes are
// written (leave, host handover, game start, game over, room close), never per-move state.
import { prisma, type Prisma } from "@playroom/db";
import { playerName } from "@playroom/shared";

const playerSelect = {
  joinedAt: true,
  user: { select: { id: true, name: true, displayName: true, image: true } },
} as const;

export type MemberRow = { id: string; name: string; image: string | null; joinedAt: Date };

function toMember(row: Prisma.RoomPlayerGetPayload<{ select: typeof playerSelect }>): MemberRow {
  return {
    id: row.user.id,
    name: playerName(row.user),
    image: row.user.image,
    joinedAt: row.joinedAt,
  };
}

export async function loadRoom(code: string) {
  const room = await prisma.room.findUnique({
    where: { code },
    select: {
      id: true,
      code: true,
      status: true,
      hostId: true,
      settings: true,
      game: { select: { slug: true, minPlayers: true, maxPlayers: true } },
      players: { orderBy: { joinedAt: "asc" }, select: playerSelect },
    },
  });
  if (!room) return null;
  return { ...room, players: room.players.map(toMember) };
}

/** A seat added after the room was loaded (the player joined through the web app). */
export async function findMember(roomId: string, userId: string): Promise<MemberRow | null> {
  const row = await prisma.roomPlayer.findUnique({
    where: { roomId_userId: { roomId, userId } },
    select: playerSelect,
  });
  return row ? toMember(row) : null;
}

/** Frees the seat and, if the host left, records the new host. */
export async function removeMember(roomId: string, userId: string, newHostId: string | null) {
  await prisma.$transaction([
    prisma.roomPlayer.deleteMany({ where: { roomId, userId } }),
    ...(newHostId ? [prisma.room.update({ where: { id: roomId }, data: { hostId: newHostId } })] : []),
  ]);
}

export async function markPlaying(roomId: string, settings: Record<string, unknown>) {
  await prisma.room.update({
    where: { id: roomId },
    data: { status: "PLAYING", settings: settings as Prisma.InputJsonObject },
  });
}

/** Back to the lobby without results: the game server restarted mid-game. */
export async function markLobby(roomId: string) {
  await prisma.room.updateMany({ where: { id: roomId, status: "PLAYING" }, data: { status: "LOBBY" } });
}

/** Host handover on its own: a player who leaves mid-game keeps their seat row until game over. */
export async function setHost(roomId: string, hostId: string) {
  await prisma.room.update({ where: { id: roomId }, data: { hostId } });
}

export type ScoreRow = { userId: string; score: number; placed: number; credits: number };

/**
 * Game over, in one transaction: add each in-game score to RoomPlayer.score (the
 * room's running total across "Play again" rounds), add each player's credits
 * (the rank-based reward) to User.totalPoints, free the seats
 * of players who left mid-game, and put the room back in LOBBY for "Play again".
 */
export async function saveGameResults(roomId: string, scores: ScoreRow[], leftUserIds: string[]) {
  await prisma.$transaction([
    ...scores.flatMap(({ userId, score, placed, credits }) => [
      // updateMany: a seat freed through the web app's leave route is simply skipped.
      prisma.roomPlayer.updateMany({
        where: { roomId, userId },
        data: { score: { increment: score }, placed: { increment: placed } },
      }),
      prisma.user.updateMany({ where: { id: userId }, data: { totalPoints: { increment: credits } } }),
    ]),
    ...(leftUserIds.length > 0
      ? [prisma.roomPlayer.deleteMany({ where: { roomId, userId: { in: leftUserIds } } })]
      : []),
    prisma.room.update({ where: { id: roomId }, data: { status: "LOBBY" } }),
  ]);
}

/** Room closed after being empty; seats of mid-game leavers are freed too. */
export async function markFinished(roomId: string, leftUserIds: string[] = []) {
  await prisma.$transaction([
    ...(leftUserIds.length > 0
      ? [prisma.roomPlayer.deleteMany({ where: { roomId, userId: { in: leftUserIds } } })]
      : []),
    prisma.room.update({
      where: { id: roomId },
      data: { status: "FINISHED", finishedAt: new Date() },
    }),
  ]);
}
