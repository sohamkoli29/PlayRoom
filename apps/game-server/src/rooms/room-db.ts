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

/**
 * Back to the lobby without results: the game server restarted mid-game.
 * `settings` (when given) drops the lost game's deleted photo.
 */
export async function markLobby(roomId: string, settings?: Record<string, unknown>) {
  await prisma.room.updateMany({
    where: { id: roomId, status: "PLAYING" },
    data: { status: "LOBBY", ...(settings ? { settings: settings as Prisma.InputJsonObject } : {}) },
  });
}

/** Host handover on its own: a player who leaves mid-game keeps their seat row until game over. */
export async function setHost(roomId: string, hostId: string) {
  await prisma.room.update({ where: { id: roomId }, data: { hostId } });
}

export type ScoreRow = { userId: string; score: number; placed: number; bestStreak: number; badges: string[] };

/**
 * Game over, in one idempotent transaction:
 * - a GameResult row per player (the guard: a second call for the same gameId
 *   writes nothing, so a repeated game:over or a retried write can't double-count),
 * - RoomPlayer gets this game's score, placed, bestStreak and badges,
 * - User.totalPoints += score,
 * - seats of players who left mid-game are freed and the room goes back to LOBBY
 *   for "Play again" (with `settings`, when given: an uploaded photo's url and
 *   publicId are cleared once the file is deleted).
 * Returns false if this game was already saved.
 */
export async function saveGameResults(
  game: { gameId: string; roomId: string; completed: boolean; settings?: Record<string, unknown> },
  scores: ScoreRow[],
  leftUserIds: string[],
): Promise<boolean> {
  const { gameId, roomId, completed, settings } = game;
  return prisma.$transaction(async (tx) => {
    const saved = await tx.gameResult.findFirst({ where: { gameId }, select: { id: true } });
    if (saved) return false;
    // A player whose account is gone can't get a row (foreign key); skip them.
    const users = await tx.user.findMany({
      where: { id: { in: scores.map((s) => s.userId) } },
      select: { id: true },
    });
    const known = new Set(users.map((u) => u.id));
    const rows = scores.filter((s) => known.has(s.userId));
    // The unique (gameId, userId) index backs the check above if two writes race.
    await tx.gameResult.createMany({
      data: rows.map(({ userId, score, placed, bestStreak, badges }) => ({
        gameId,
        roomId,
        userId,
        score,
        placed,
        bestStreak,
        badges,
        completed,
      })),
    });
    for (const { userId, score, placed, bestStreak, badges } of rows) {
      // updateMany: a seat freed through the web app's leave route is simply skipped.
      await tx.roomPlayer.updateMany({ where: { roomId, userId }, data: { score, placed, bestStreak, badges } });
      if (score > 0) await tx.user.update({ where: { id: userId }, data: { totalPoints: { increment: score } } });
    }
    if (leftUserIds.length > 0) {
      await tx.roomPlayer.deleteMany({ where: { roomId, userId: { in: leftUserIds } } });
    }
    await tx.room.update({
      where: { id: roomId },
      data: { status: "LOBBY", ...(settings ? { settings: settings as Prisma.InputJsonObject } : {}) },
    });
    return true;
  });
}

/** Room closed after being empty; seats of mid-game leavers are freed too, and a deleted photo is forgotten. */
export async function markFinished(roomId: string, leftUserIds: string[] = [], settings?: Record<string, unknown>) {
  await prisma.$transaction([
    ...(leftUserIds.length > 0
      ? [prisma.roomPlayer.deleteMany({ where: { roomId, userId: { in: leftUserIds } } })]
      : []),
    prisma.room.update({
      where: { id: roomId },
      data: {
        status: "FINISHED",
        finishedAt: new Date(),
        ...(settings ? { settings: settings as Prisma.InputJsonObject } : {}),
      },
    }),
  ]);
}
