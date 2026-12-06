import { randomUUID } from "node:crypto";
import {
  CHAT_RATE_LIMIT,
  PICK_NEW_IMAGE,
  PlatformEvents as E,
  REACTION_RATE_LIMIT,
  firstPoster,
  gameSettingsSchemas,
  isKnownGameSlug,
  startBlockReason,
  type AckResponse,
  type GameOverPayload,
  type ReactionEmoji,
  type RoomState,
  type RoomStatusValue,
} from "@playroom/shared";
import type { DeleteReason, TempImages } from "../cleanup/tempImages.ts";
import type { FinalScore, GameContext, GameModule, GameOverExtra } from "../games/GameModule.ts";
import { getGameModuleFactory } from "../games/registry.ts";
import { RateLimiter } from "../lib/rate-limit.ts";
import type { AppServer, AppSocket } from "../types.ts";
import {
  findMember,
  loadRoom,
  markFinished,
  markLobby,
  markPlaying,
  removeMember,
  saveGameResults,
  setHost,
  type MemberRow,
} from "./room-db.ts";

type LivePlayer = MemberRow & {
  ready: boolean;
  /** Socket ids of this user's open tabs; online while non-empty. */
  sockets: Set<string>;
  /** Runs out PLAYER_GRACE_MS after the last tab disconnects, then the seat is freed. */
  offlineTimer: NodeJS.Timeout | null;
};

/** One game being played in a room. */
type RunningGame = {
  /** Unique per game played; makes the game-over write idempotent. */
  id: string;
  module: GameModule;
  ctx: GameContext<unknown>;
  startedAt: number;
  /** Everyone who played, with the name and avatar to show on the results screen. */
  roster: Map<string, { name: string; image: string | null }>;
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
  game: RunningGame | null;
  /** Last game's results, shown until the host presses "Play again". */
  results: GameOverPayload | null;
  /** A one-off message for the lobby, e.g. "the game server restarted". Cleared on start. */
  notice: string | null;
  /** A one-off message for the host only, e.g. "Pick a new photo or poster". */
  hostNotice: string | null;
  /** Serialises settings changes, which may wait for Cloudinary to check an upload. */
  settingsQueue: Promise<unknown>;
  /**
   * Players who left while a game was running. Their seat row stays in Neon until
   * game over, so their score can still be saved; then the seat is freed.
   */
  leftMidGame: Set<string>;
  /** Serialises this room's DB writes so they land in the order they happened. */
  dbQueue: Promise<unknown>;
  chatLimiter: RateLimiter;
  reactionLimiter: RateLimiter;
};

type Options = { playerGraceMs: number; emptyRoomCloseMs: number; tempImages?: TempImages };

/** An uploaded photo in a room's settings, if there is one (jigsaw only). */
type UploadRef = { source: "upload"; url: string | null; publicId: string | null; width?: number | null; height?: number | null };

function uploadOf(settings: Record<string, unknown>): UploadRef | null {
  const image = settings.image as { source?: unknown } | undefined;
  return image && typeof image === "object" && image.source === "upload" ? (image as UploadRef) : null;
}

/** Settings with the upload reference cleared (the file is deleted). */
function withoutUpload(settings: Record<string, unknown>): Record<string, unknown> {
  return { ...settings, image: { source: "upload", url: null, publicId: null, width: null, height: null } };
}
type Joined = { room: LiveRoom; player: LivePlayer };

const OK: AckResponse = { ok: true };
const SERVER_RESTARTED_NOTICE =
  "The game server restarted, so the game in progress was lost. The host can start a new one.";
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
    room.leftMidGame.delete(userId);
    this.broadcast(room);
    if (room.game) {
      room.game.roster.set(userId, { name: player.name, image: player.image });
      this.runGame(room, (game) => game.module.onJoin(game.ctx, userId));
    }
    return OK;
  }

  /** A tab closed or lost its connection. The seat is kept for the grace period. */
  disconnect(socket: AppSocket) {
    const room = this.rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.data.userId);
    if (!room || !player || !player.sockets.delete(socket.id)) return;
    if (player.sockets.size === 0) {
      // Let go of anything they were holding now, not after the reconnect window.
      this.runGame(room, (game) => game.module.onDisconnect?.(game.ctx, player.id));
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

  /**
   * The host changed settings. An uploaded photo is checked with Cloudinary first
   * (it must be in playroom/temp/ and tagged for this room); the url and size
   * Cloudinary reports replace whatever the browser sent. When the image changes,
   * the previous upload is deleted. Changes are applied one at a time, in order.
   */
  updateSettings(socket: AppSocket, raw: Record<string, unknown>): Promise<AckResponse> {
    const joined = this.joined(socket);
    if ("error" in joined) return Promise.resolve(fail(joined.error));
    const { room } = joined;
    const run = room.settingsQueue.then(() => this.applySettings(socket, room, raw));
    room.settingsQueue = run.catch(() => undefined);
    return run;
  }

  private async applySettings(socket: AppSocket, room: LiveRoom, raw: Record<string, unknown>): Promise<AckResponse> {
    const check = () => {
      const player = room.players.get(socket.data.userId);
      if (this.rooms.get(room.code) !== room || !player?.sockets.has(socket.id)) return "Join the room first";
      if (room.hostId !== player.id) return "Only the host can change settings";
      if (room.status !== "LOBBY" || room.game) return "Settings are locked once the game starts";
      return null;
    };
    const refused = check();
    if (refused) return fail(refused);
    if (!isKnownGameSlug(room.gameSlug)) return fail("This game has no settings");

    const parsed = gameSettingsSchemas[room.gameSlug].safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid settings");
    let next: Record<string, unknown> = parsed.data;
    const previous = uploadOf(room.settings);
    const wanted = uploadOf(next);

    let verifiedNew: string | null = null;
    if (wanted) {
      if (!wanted.publicId) return fail(PICK_NEW_IMAGE);
      if (previous?.publicId === wanted.publicId && previous.url) {
        // Same photo as before (another setting changed): keep the checked values.
        next = { ...next, image: previous };
      } else {
        const tempImages = this.options.tempImages;
        if (!tempImages?.enabled) return fail("Photo uploads aren't set up on the game server");
        const result = await tempImages.verify(wanted.publicId, room.code);
        if (!result.ok) {
          console.warn(`[rooms] ${room.code}: refused upload ${wanted.publicId}: ${result.error}`);
          return fail(result.error);
        }
        const { url, publicId, width, height } = result.upload;
        next = { ...next, image: { source: "upload", url, publicId, width, height } };
        verifiedNew = publicId;
        // Things may have changed while Cloudinary answered.
        const late = check();
        if (late) {
          this.deleteUpload(room, publicId, "unused");
          return fail(late);
        }
      }
    }

    room.settings = next;
    room.hostNotice = null;
    // The host swapped the image (for a poster or another photo): the old file goes.
    if (previous?.publicId && previous.publicId !== uploadOf(next)?.publicId) {
      this.deleteUpload(room, previous.publicId, "image swapped");
    }
    if (verifiedNew) console.log(`[rooms] ${room.code}: host chose upload ${verifiedNew}`);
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
    const createGame = getGameModuleFactory(room.gameSlug);
    if (!createGame) return fail("This game can't be played yet");
    const module = createGame();
    const unplayable = module.validateSettings?.(room.settings) ?? null;
    if (unplayable) return fail(unplayable);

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
    room.results = null;
    room.notice = null;
    room.hostNotice = null;
    for (const p of room.players.values()) p.ready = false;
    room.game = this.createGame(room, module);
    this.broadcast(room);
    this.runGame(room, (game) => game.module.onInit(game.ctx));
    return OK;
  }

  /** Host's "Play again" on the results screen: everyone goes back to the lobby. */
  playAgain(socket: AppSocket): AckResponse {
    const joined = this.joined(socket);
    if ("error" in joined) return fail(joined.error);
    const { room, player } = joined;
    if (room.hostId !== player.id) return fail("Only the host can start another round");
    if (room.status !== "LOBBY") return fail("The game is still running");
    room.results = null;
    room.notice = null;
    // After a custom puzzle the photo is gone: start again from the first poster.
    if (uploadOf(room.settings)) {
      room.settings = { ...room.settings, image: { source: "poster", slug: firstPoster().slug } };
      room.hostNotice = PICK_NEW_IMAGE;
    }
    for (const p of room.players.values()) p.ready = false;
    this.broadcast(room);
    return OK;
  }

  // ---------- game events (routed to the room's GameModule) ----------

  /** A game view mounted and wants the full state again. */
  syncGame(socket: AppSocket): AckResponse {
    const joined = this.joined(socket);
    if ("error" in joined) return fail(joined.error);
    const { room, player } = joined;
    if (room.game) this.runGame(room, (game) => game.module.onJoin(game.ctx, player.id));
    return OK;
  }

  /** Any event that isn't a platform event. The payload is validated by the module. */
  gameEvent(socket: AppSocket, event: string, payload: unknown): AckResponse {
    const joined = this.joined(socket);
    if ("error" in joined) return fail(joined.error);
    const { room, player } = joined;
    const game = room.game;
    if (!game) return fail("No game is running");
    if (!game.module.events.includes(event)) return fail("Unknown game event");
    this.runGame(room, (g) => g.module.onEvent(g.ctx, player.id, event, payload));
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
      room.game?.module.dispose();
      room.game = null;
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

    // PLAYING in Neon but not in memory: this server restarted mid-game. Live game
    // state is never saved (no per-move DB writes), so the game is lost and the
    // room goes back to the lobby with a notice.
    const restarted = row.status === "PLAYING";
    const schema = isKnownGameSlug(row.game.slug) ? gameSettingsSchemas[row.game.slug] : null;
    const parsedSettings = schema?.safeParse(row.settings);
    let settings: Record<string, unknown> = parsedSettings?.success
      ? parsedSettings.data
      : ((row.settings ?? {}) as Record<string, unknown>);
    // A photo left from a game this server lost (it restarted): delete it now.
    const leftover = uploadOf(settings)?.publicId ?? null;
    if (leftover) settings = withoutUpload(settings);
    const room: LiveRoom = {
      id: row.id,
      code: row.code,
      gameSlug: row.game.slug,
      minPlayers: row.game.minPlayers,
      status: restarted ? "LOBBY" : row.status,
      hostId: row.hostId,
      settings,
      players: new Map(),
      emptyTimer: null,
      starting: false,
      game: null,
      results: null,
      notice: restarted ? SERVER_RESTARTED_NOTICE : null,
      hostNotice: null,
      settingsQueue: Promise.resolve(),
      leftMidGame: new Set(),
      dbQueue: Promise.resolve(),
      chatLimiter: new RateLimiter(CHAT_RATE_LIMIT.messages, CHAT_RATE_LIMIT.windowMs),
      reactionLimiter: new RateLimiter(REACTION_RATE_LIMIT.reactions, REACTION_RATE_LIMIT.windowMs),
    };
    // Everyone starts offline; anyone who doesn't connect within the grace period
    // (e.g. their tab was closed while the server was asleep) loses the seat.
    for (const member of row.players) this.addPlayer(room, member);
    this.rooms.set(code, room);
    if (restarted) {
      this.persist(room, () => markLobby(room.id, leftover ? room.settings : undefined));
      console.log(`[rooms] ${code}: was mid-game when the server restarted, back to lobby`);
    }
    if (leftover) this.deleteUpload(room, leftover, "server restarted");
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

    if (room.game) {
      room.leftMidGame.add(userId);
      this.runGame(room, (game) => game.module.onLeave(game.ctx, userId));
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

    if (room.game) {
      // Seat row kept until game over so the score can be saved (see leftMidGame).
      if (newHostId) this.persist(room, () => setHost(room.id, newHostId));
    } else {
      this.persist(room, () => removeMember(room.id, userId, newHostId));
    }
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
    room.game?.module.dispose();
    room.game = null;
    const leftUserIds = [...room.leftMidGame];
    const upload = uploadOf(room.settings)?.publicId ?? null;
    if (upload) {
      this.deleteUpload(room, upload, "room closed");
      room.settings = withoutUpload(room.settings);
    }
    const settings = upload ? room.settings : undefined;
    this.persist(room, () => markFinished(room.id, leftUserIds, settings));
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
      results: room.results,
      notice: room.notice,
      hostNotice: room.hostNotice,
    };
  }

  private createGame(room: LiveRoom, module: GameModule): RunningGame {
    const roster = new Map<string, { name: string; image: string | null }>();
    for (const p of room.players.values()) roster.set(p.id, { name: p.name, image: p.image });
    const game: RunningGame = {
      id: randomUUID(),
      module,
      startedAt: Date.now(),
      roster,
      ctx: {
        roomCode: room.code,
        settings: room.settings,
        players: () =>
          [...room.players.values()]
            .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime())
            .map((p) => ({ id: p.id, name: p.name, image: p.image, online: p.sockets.size > 0 })),
        broadcast: (event, payload, options) => {
          const except = options?.except ? [...(room.players.get(options.except)?.sockets ?? [])] : [];
          this.emitRaw(room.code, event, payload, { except, volatile: options?.volatile ?? false });
        },
        sendTo: (userId, event, payload) => {
          for (const socketId of room.players.get(userId)?.sockets ?? []) {
            this.emitRaw(socketId, event, payload);
          }
        },
        endGame: (scores, extra) => this.finishGame(room, game, scores, extra),
      },
    };
    return game;
  }

  /** Calls into a game module; a bug in one game must not take the server down. */
  private runGame(room: LiveRoom, call: (game: RunningGame) => void) {
    if (!room.game) return;
    try {
      call(room.game);
    } catch (error) {
      console.error(`[rooms] ${room.code}: ${room.gameSlug} module threw`, error);
    }
  }

  /** Game over: results to everyone, back to LOBBY, one DB transaction. */
  private finishGame(room: LiveRoom, game: RunningGame, scores: FinalScore[], extra?: GameOverExtra) {
    if (room.game !== game) return;
    room.game = null;
    game.module.dispose();

    const results: GameOverPayload = {
      durationSec: Math.round((Date.now() - game.startedAt) / 1000),
      scores: scores.map((s) => {
        const who = game.roster.get(s.userId);
        return {
          userId: s.userId,
          name: who?.name ?? "Player",
          image: who?.image ?? null,
          // No negative points, ever.
          score: Math.max(0, s.score),
          placed: s.placed,
          bestStreak: s.bestStreak ?? 0,
          badges: s.badges ?? [],
        };
      }),
      ...(extra?.placedBy ? { placedBy: extra.placedBy } : {}),
      ...(extra?.reason ? { reason: extra.reason } : {}),
      ...(extra?.jigsaw ? { jigsaw: extra.jigsaw } : {}),
    };
    // Status goes back to LOBBY (not FINISHED) so "Play again" works; FINISHED
    // is only for closed rooms. The results screen shows until the host moves on.
    room.status = "LOBBY";
    room.results = results;
    for (const p of room.players.values()) p.ready = false;
    const leftUserIds = [...room.leftMidGame];
    room.leftMidGame.clear();
    // A custom puzzle's photo lives only for its game: delete it, forget it.
    const upload = uploadOf(room.settings)?.publicId ?? null;
    if (upload) {
      this.deleteUpload(room, upload, "game over");
      room.settings = withoutUpload(room.settings);
    }

    this.io.to(room.code).emit(E.GameOver, results);
    this.broadcast(room);
    // Neon gets exactly what the end screen shows.
    const rows = results.scores.map(({ userId, score, placed, bestStreak, badges }) => ({
      userId,
      score,
      placed,
      bestStreak,
      badges,
    }));
    const saved = {
      gameId: game.id,
      roomId: room.id,
      completed: results.reason === "completed",
      // Neon's copy of the settings drops the deleted photo too.
      ...(upload ? { settings: room.settings } : {}),
    };
    this.persist(room, () => saveGameResults(saved, rows, leftUserIds));
    console.log(`[rooms] ${room.code}: game over after ${results.durationSec}s`);
  }

  /** Deletes a temporary photo in the background (logged; the hourly sweep catches failures). */
  private deleteUpload(room: LiveRoom, publicId: string, reason: DeleteReason) {
    void this.options.tempImages?.delete(publicId, reason, room.code);
  }

  /** Game modules use their own event names, outside the typed platform map. */
  private emitRaw(
    target: string,
    event: string,
    payload: unknown,
    options: { except?: string[]; volatile?: boolean } = {},
  ) {
    let to = this.io.to(target);
    if (options.except && options.except.length > 0) to = to.except(options.except);
    if (options.volatile) to = to.volatile;
    (to as unknown as { emit(e: string, p: unknown): boolean }).emit(event, payload);
  }

  private broadcast(room: LiveRoom) {
    this.io.to(room.code).emit(E.RoomState, this.stateOf(room));
  }
}
