import { randomUUID } from "node:crypto";
import {
  CHAT_RATE_LIMIT,
  PlatformEvents as E,
  REACTION_RATE_LIMIT,
  gameSettingsSchemas,
  isKnownGameSlug,
  startBlockReason,
  type AckResponse,
  type ReactionEmoji,
  type RoomState,
  type RoomStatusValue,
} from "@playroom/shared";
import { RateLimiter } from "../lib/rate-limit.ts";
import type { AppServer, AppSocket } from "../types.ts";
import {
  findMember,
  loadRoom,
  markFinished,
  markPlaying,
  removeMember,
  type MemberRow,
} from "./room-db.ts";

type LivePlayer = MemberRow & {
  ready: boolean;
  /** Socket ids of this user's open tabs; online while non-empty. */
  sockets: Set<string>;
  /** Runs out PLAYER_GRACE_MS after the last tab disconnects, then the seat is freed. */
  offlineTimer: NodeJS.Timeout | null;
};

type LiveRoom = {
  id: string;
  code: string;
  gameSlug: string;
  minPlayers: number;
  status: RoomStatusValue;
  hostId: string;
  settings: Record<string, unknown>;
  players: Map<string, LivePlayer>;
  /** Runs out EMPTY_ROOM_CLOSE_MS after the last player leaves, then the room is FINISHED. */
  emptyTimer: NodeJS.Timeout | null;
  starting: boolean;
  /** Serialises this room's DB writes so they land in the order they happened. */
  dbQueue: Promise<unknown>;
  chatLimiter: RateLimiter;
  reactionLimiter: RateLimiter;
};

type Options = { playerGraceMs: number; emptyRoomCloseMs: number };
type Joined = { room: LiveRoom; player: LivePlayer };

const OK: AckResponse = { ok: true };
const PERSIST_ATTEMPTS = 3;
const fail = (error: string): AckResponse => ({ ok: false, error });

function stopTimer(timer: NodeJS.Timeout | null): null {
  if (timer) clearTimeout(timer);
  return null;
}

/**
 * In-memory rooms: presence, ready flags, settings, status and host. Neon is read
 * when a room is first needed and written only for leaves, game start and close.
 */
export class RoomManager {
  private readonly rooms = new Map<string, LiveRoom>();
  private readonly loading = new Map<string, Promise<LiveRoom | "missing" | "finished">>();

  constructor(
    private readonly io: AppServer,
    private readonly options: Options,
  ) {}

  // ---------- presence ----------

  async join(socket: AppSocket, code: string): Promise<AckResponse> {
    const { userId, roomCode } = socket.data;
    if (code !== roomCode) return fail("Your token is for a different room");

    const room = await this.getOrLoad(code);
    if (room === "missing") return fail("No room with that code");
    if (room === "finished") return fail("That game has already finished");

    let player = room.players.get(userId);
    if (!player) {
      // Joined through the web app after this room was loaded.
      const member = await findMember(room.id, userId);
      if (!member) return fail("You're not a member of this room");
      if (this.rooms.get(code) !== room) return fail("That game has already finished");
      player = room.players.get(userId) ?? this.addPlayer(room, member);
    }
    if (socket.disconnected) return OK;

    // The token carries the freshest name and avatar.
    player.name = socket.data.name;
    player.image = socket.data.image;
    player.sockets.add(socket.id);
    player.offlineTimer = stopTimer(player.offlineTimer);
    room.emptyTimer = stopTimer(room.emptyTimer);
    await socket.join(code);
    this.broadcast(room);
    return OK;
  }

  /** A tab closed or lost its connection. The seat is kept for the grace period. */
  disconnect(socket: AppSocket) {
    const room = this.rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.data.userId);
    if (!room || !player || !player.sockets.delete(socket.id)) return;
    if (player.sockets.size === 0) {
      player.offlineTimer = stopTimer(player.offlineTimer);
      player.offlineTimer = setTimeout(
        () => this.removePlayer(room, player.id),
        this.options.playerGraceMs,
      );
    }
    this.broadcast(room);
  }

  leave(socket: AppSocket): AckResponse {
    const room = this.rooms.get(socket.data.roomCode);
    if (!room?.players.has(socket.data.userId)) return fail("You're not in this room");
    this.removePlayer(room, socket.data.userId);
    return OK;
  }

  // ---------- lobby ----------

  setReady(socket: AppSocket, ready: boolean): AckResponse {
    const joined = this.joined(socket);
    if ("error" in joined) return fail(joined.error);
    const { room, player } = joined;
    if (room.status !== "LOBBY") return fail("The game has already started");
    if (room.hostId === player.id) return fail("The host doesn't need to get ready");
    player.ready = ready;
    this.broadcast(room);
    return OK;
  }

  updateSettings(socket: AppSocket, raw: Record<string, unknown>): AckResponse {
    const joined = this.joined(socket);
    if ("error" in joined) return fail(joined.error);
    const { room, player } = joined;
    if (room.hostId !== player.id) return fail("Only the host can change settings");
    if (room.status !== "LOBBY") return fail("Settings are locked once the game starts");
    if (!isKnownGameSlug(room.gameSlug)) return fail("This game has no settings");

    const parsed = gameSettingsSchemas[room.gameSlug].safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid settings");
    room.settings = parsed.data;
    this.broadcast(room);
    return OK;
  }

  async start(socket: AppSocket): Promise<AckResponse> {
    const joined = this.joined(socket);
    if ("error" in joined) return fail(joined.error);
    const { room, player } = joined;
    if (room.hostId !== player.id) return fail("Only the host can start the game");
    if (room.starting) return fail("The game is already starting");
    const blocked = startBlockReason(this.stateOf(room), room.minPlayers);
    if (blocked) return fail(blocked);

    room.starting = true;
    try {
      // Status and the final settings go to Neon in one write.
      await this.enqueue(room, () => markPlaying(room.id, room.settings));
    } catch (error) {
      console.error(`[rooms] ${room.code}: start failed`, error);
      return fail("Couldn't start the game, please try again");
    } finally {
      room.starting = false;
    }
    room.status = "PLAYING";
    for (const p of room.players.values()) p.ready = false;
    // TODO(M6): hand over to the game's GameModule (onInit) here.
    this.broadcast(room);
    return OK;
  }

  // ---------- chat and reactions ----------

  chat(socket: AppSocket, text: string): AckResponse {
    const joined = this.joined(socket);
    if ("error" in joined) return fail(joined.error);
    const { room, player } = joined;
    if (!room.chatLimiter.take(player.id)) return fail("You're sending messages too fast");
    this.io.to(room.code).emit(E.ChatMessage, {
      id: randomUUID(),
      userId: player.id,
      name: player.name,
      text,
      at: Date.now(),
    });
    return OK;
  }

  react(socket: AppSocket, emoji: ReactionEmoji): AckResponse {
    const joined = this.joined(socket);
    if ("error" in joined) return fail(joined.error);
    const { room, player } = joined;
    if (!room.reactionLimiter.take(player.id)) return fail("Slow down a little");
    this.io.to(room.code).emit(E.Reaction, { id: randomUUID(), userId: player.id, emoji });
    return OK;
  }

  /** Stops every timer so the process can exit (SIGTERM). Live state is not saved. */
  shutdown() {
    for (const room of this.rooms.values()) {
      room.emptyTimer = stopTimer(room.emptyTimer);
      for (const player of room.players.values()) {
        player.offlineTimer = stopTimer(player.offlineTimer);
      }
    }
  }

  /** Waits for queued DB writes (used on shutdown). */
  async flush() {
    await Promise.allSettled([...this.rooms.values()].map((room) => room.dbQueue));
  }

  // ---------- internals ----------

  private async getOrLoad(code: string) {
    const live = this.rooms.get(code);
    if (live) return live;
    // Two tabs joining at once share one DB load.
    let pending = this.loading.get(code);
    if (!pending) {
      pending = this.load(code).finally(() => this.loading.delete(code));
      this.loading.set(code, pending);
    }
    return pending;
  }

  private async load(code: string): Promise<LiveRoom | "missing" | "finished"> {
    const row = await loadRoom(code);
    if (!row) return "missing";
    if (row.status === "FINISHED") return "finished";

    const schema = isKnownGameSlug(row.game.slug) ? gameSettingsSchemas[row.game.slug] : null;
    const parsedSettings = schema?.safeParse(row.settings);
    const room: LiveRoom = {
      id: row.id,
      code: row.code,
      gameSlug: row.game.slug,
      minPlayers: row.game.minPlayers,
      status: row.status,
      hostId: row.hostId,
      settings: parsedSettings?.success
        ? parsedSettings.data
        : ((row.settings ?? {}) as Record<string, unknown>),
      players: new Map(),
      emptyTimer: null,
      starting: false,
      dbQueue: Promise.resolve(),
      chatLimiter: new RateLimiter(CHAT_RATE_LIMIT.messages, CHAT_RATE_LIMIT.windowMs),
      reactionLimiter: new RateLimiter(REACTION_RATE_LIMIT.reactions, REACTION_RATE_LIMIT.windowMs),
    };
    // Everyone starts offline; anyone who doesn't connect within the grace period
    // (e.g. their tab was closed while the server was asleep) loses the seat.
    for (const member of row.players) this.addPlayer(room, member);
    this.rooms.set(code, room);
    if (room.players.size === 0) this.startEmptyTimer(room);
    console.log(`[rooms] ${code}: loaded with ${room.players.size} seat(s)`);
    return room;
  }

  private addPlayer(room: LiveRoom, member: MemberRow): LivePlayer {
    const player: LivePlayer = { ...member, ready: false, sockets: new Set(), offlineTimer: null };
    player.offlineTimer = setTimeout(
      () => this.removePlayer(room, player.id),
      this.options.playerGraceMs,
    );
    room.players.set(player.id, player);
    return player;
  }

  /** Leave or grace-period timeout: free the seat, hand host on, close if empty. */
  private removePlayer(room: LiveRoom, userId: string) {
    const player = room.players.get(userId);
    if (!player) return;
    player.offlineTimer = stopTimer(player.offlineTimer);
    room.players.delete(userId);
    room.chatLimiter.forget(userId);
    room.reactionLimiter.forget(userId);

    let newHostId: string | null = null;
    if (room.hostId === userId) {
      const next = [...room.players.values()].sort(
        (a, b) => a.joinedAt.getTime() - b.joinedAt.getTime(),
      )[0];
      if (next) {
        room.hostId = next.id;
        newHostId = next.id;
      }
    }

    this.io.to(room.code).emit(E.PlayerLeft, { userId });
    // Detach the leaver's tabs; their client shows "you left this room". Deferred a
    // tick so the room:leave acknowledgement reaches the tab that asked first.
    const leaverSockets = [...player.sockets];
    setImmediate(() => {
      for (const socketId of leaverSockets) {
        const socket = this.io.sockets.sockets.get(socketId);
        void socket?.leave(room.code);
        socket?.disconnect(true);
      }
    });

    this.persist(room, () => removeMember(room.id, userId, newHostId));
    console.log(`[rooms] ${room.code}: ${userId} left${newHostId ? `, host → ${newHostId}` : ""}`);
    if (room.players.size === 0) this.startEmptyTimer(room);
    this.broadcast(room);
  }

  private startEmptyTimer(room: LiveRoom) {
    room.emptyTimer = stopTimer(room.emptyTimer);
    room.emptyTimer = setTimeout(() => this.closeRoom(room), this.options.emptyRoomCloseMs);
  }

  private closeRoom(room: LiveRoom) {
    if (room.players.size > 0 || this.rooms.get(room.code) !== room) return;
    this.rooms.delete(room.code);
    this.persist(room, () => markFinished(room.id));
    console.log(`[rooms] ${room.code}: closed after being empty`);
  }

  private joined(socket: AppSocket): Joined | { error: string } {
    const room = this.rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.data.userId);
    if (!room || !player?.sockets.has(socket.id)) return { error: "Join the room first" };
    return { room, player };
  }

  private enqueue<T>(room: LiveRoom, write: () => Promise<T>): Promise<T> {
    const result = room.dbQueue.then(write);
    room.dbQueue = result.catch(() => undefined);
    return result;
  }

  /** Background write with retries: a lost write would leave Neon out of step. */
  private persist(room: LiveRoom, write: () => Promise<unknown>) {
    const withRetry = async () => {
      for (let attempt = 1; ; attempt++) {
        try {
          return await write();
        } catch (error) {
          if (attempt >= PERSIST_ATTEMPTS) throw error;
          console.warn(`[rooms] ${room.code}: DB write failed (attempt ${attempt}), retrying`);
          await new Promise((resolve) => setTimeout(resolve, attempt * 1_000));
        }
      }
    };
    this.enqueue(room, withRetry).catch((error: unknown) => {
      console.error(`[rooms] ${room.code}: DB write failed`, error);
    });
  }

  private stateOf(room: LiveRoom): RoomState {
    const players = [...room.players.values()]
      .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime())
      .map((p) => ({
        id: p.id,
        name: p.name,
        image: p.image,
        online: p.sockets.size > 0,
        ready: p.ready,
      }));
    return {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      players,
      settings: room.settings,
    };
  }

  private broadcast(room: LiveRoom) {
    this.io.to(room.code).emit(E.RoomState, this.stateOf(room));
  }
}
