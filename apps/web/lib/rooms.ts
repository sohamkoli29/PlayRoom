import { randomInt } from "node:crypto";
import { Prisma, prisma } from "@playroom/db";
import {
  gameSettingsSchemas,
  generateRoomCode,
  isKnownGameSlug,
  playerName,
  type JoinErrorCode,
  type RoomInfo,
} from "@playroom/shared";

export type RoomResult =
  | { ok: true; code: string }
  | { ok: false; status: number; error: string; reason?: JoinErrorCode };

function fail(status: number, error: string, reason?: JoinErrorCode): RoomResult {
  return { ok: false, status, error, reason };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** Creates a room for an enabled game and seats the creator as host, in one transaction. */
export async function createRoom(
  userId: string,
  gameSlug: string,
  rawSettings: Record<string, unknown>,
): Promise<RoomResult> {
  const game = await prisma.game.findUnique({ where: { slug: gameSlug } });
  if (!game || !game.enabled) return fail(404, "That game isn't available");
  if (!isKnownGameSlug(game.slug)) return fail(400, "That game can't be played yet");

  const settings = gameSettingsSchemas[game.slug].safeParse(rawSettings);
  if (!settings.success) {
    return fail(400, settings.error.issues[0]?.message ?? "Invalid game settings");
  }
  // Photos are uploaded from the lobby, where the game server checks them.
  const image = (settings.data as { image?: { source?: string } }).image;
  if (image?.source === "upload") return fail(400, "Upload a photo from the lobby instead");

  // 32^6 ≈ 1 billion codes, so a clash is rare; retry a few times if one happens.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateRoomCode(randomInt);
    try {
      await prisma.$transaction(async (tx) => {
        const room = await tx.room.create({
          data: { code, gameId: game.id, hostId: userId, settings: settings.data },
        });
        await tx.roomPlayer.create({ data: { roomId: room.id, userId } });
      });
      return { ok: true, code };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
  return fail(503, "Couldn't create a room code, please try again");
}

/**
 * Seats the player if the room exists, isn't finished and has a free seat.
 * Re-joining a room you're already in is a no-op success.
 */
export async function joinRoom(userId: string, code: string): Promise<RoomResult> {
  const room = await prisma.room.findUnique({
    where: { code },
    select: {
      id: true,
      status: true,
      game: { select: { maxPlayers: true } },
      players: { select: { userId: true } },
    },
  });
  if (!room) return fail(404, "No room with that code", "not_found");
  if (room.players.some((p) => p.userId === userId)) return { ok: true, code };
  if (room.status === "FINISHED") return fail(410, "That game has already finished", "finished");
  // Two joins racing for the last seat could both pass; fine for 2–8 friends.
  if (room.players.length >= room.game.maxPlayers) return fail(409, "That room is full", "full");

  await prisma.roomPlayer.upsert({
    where: { roomId_userId: { roomId: room.id, userId } },
    create: { roomId: room.id, userId },
    update: {},
  });
  return { ok: true, code };
}

export type LeaveResult = { ok: true } | { ok: false; status: number; error: string };

/**
 * Removes my seat. If I was host, the earliest-joined remaining player becomes
 * host; if nobody is left, the room is marked FINISHED.
 */
export async function leaveRoom(userId: string, code: string): Promise<LeaveResult> {
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({
      where: { code },
      select: {
        id: true,
        hostId: true,
        status: true,
        players: { orderBy: { joinedAt: "asc" }, select: { id: true, userId: true } },
      },
    });
    if (!room) return { ok: false, status: 404, error: "No room with that code" };
    const me = room.players.find((p) => p.userId === userId);
    if (!me) return { ok: true };
    // Finished rooms keep their seats as game history (profile "games played").
    if (room.status === "FINISHED") return { ok: true };

    await tx.roomPlayer.delete({ where: { id: me.id } });
    const remaining = room.players.filter((p) => p.userId !== userId);
    const nextHost = remaining[0];

    if (!nextHost) {
      await tx.room.update({
        where: { id: room.id },
        data: { status: "FINISHED", finishedAt: new Date() },
      });
    } else if (room.hostId === userId) {
      await tx.room.update({ where: { id: room.id }, data: { hostId: nextHost.userId } });
    }
    return { ok: true };
  });
}

/** Room info for members; "missing" if no such room, "not_member" otherwise. */
export async function getRoomForMember(
  userId: string,
  code: string,
): Promise<RoomInfo | "missing" | "not_member"> {
  const room = await prisma.room.findUnique({
    where: { code },
    select: {
      code: true,
      status: true,
      settings: true,
      createdAt: true,
      hostId: true,
      game: { select: { slug: true, name: true, minPlayers: true, maxPlayers: true } },
      players: {
        orderBy: { joinedAt: "asc" },
        select: { user: { select: { id: true, name: true, displayName: true, image: true } } },
      },
    },
  });
  if (!room) return "missing";
  if (!room.players.some((p) => p.user.id === userId)) return "not_member";

  return {
    code: room.code,
    status: room.status,
    game: room.game,
    hostId: room.hostId,
    players: room.players.map(({ user }) => ({
      id: user.id,
      name: playerName(user),
      image: user.image,
      isHost: user.id === room.hostId,
    })),
    settings: room.settings as Record<string, unknown>,
    createdAt: room.createdAt.toISOString(),
  };
}

/** Membership check for the socket token: a seat in a room that isn't finished. */
export async function checkMembership(
  userId: string,
  code: string,
): Promise<"ok" | "missing" | "not_member" | "finished"> {
  const room = await prisma.room.findUnique({
    where: { code },
    select: { status: true, players: { where: { userId }, select: { id: true } } },
  });
  if (!room) return "missing";
  if (room.players.length === 0) return "not_member";
  if (room.status === "FINISHED") return "finished";
  return "ok";
}
