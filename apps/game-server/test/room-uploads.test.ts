import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlatformEvents as E, firstPoster, type RoomState } from "@playroom/shared";
import { TempImages, type TempAsset, type TempImageStore } from "../src/cleanup/tempImages.ts";
import type { AppServer, AppSocket } from "../src/types.ts";

// Neon is replaced by an in-memory row; every write is recorded.
const db = vi.hoisted(() => ({
  room: null as null | { status: string; settings: Record<string, unknown> },
  writes: [] as { fn: string; settings?: Record<string, unknown> }[],
}));
vi.mock("../src/rooms/room-db.ts", () => ({
  loadRoom: async (code: string) =>
    db.room && {
      id: "room1",
      code,
      status: db.room.status,
      hostId: "host",
      settings: db.room.settings,
      game: { slug: "jigsaw", minPlayers: 1, maxPlayers: 8 },
      players: [
        { id: "host", name: "Host", image: null, joinedAt: new Date(1) },
        { id: "guest", name: "Guest", image: null, joinedAt: new Date(2) },
      ],
    },
  findMember: async () => null,
  removeMember: async () => db.writes.push({ fn: "removeMember" }),
  markPlaying: async (_id: string, settings: Record<string, unknown>) => db.writes.push({ fn: "markPlaying", settings }),
  markLobby: async (_id: string, settings?: Record<string, unknown>) => db.writes.push({ fn: "markLobby", settings }),
  setHost: async () => db.writes.push({ fn: "setHost" }),
  saveGameResults: async (game: { settings?: Record<string, unknown> }) => {
    db.writes.push({ fn: "saveGameResults", settings: game.settings });
    return true;
  },
  markFinished: async (_id: string, _left: string[], settings?: Record<string, unknown>) =>
    db.writes.push({ fn: "markFinished", settings }),
}));

const { RoomManager } = await import("../src/rooms/RoomManager.ts");

const CODE = "ABCDEF";
const ID = (n: number) => `playroom/temp/abcdef_${n}`;
const asset = (id: string, tags = ["temp", `room_${CODE}`]): TempAsset => ({
  public_id: id,
  resource_type: "image",
  type: "upload",
  format: "jpg",
  bytes: 1_000_000,
  width: 3024,
  height: 4032,
  secure_url: `https://res.cloudinary.com/demo/image/upload/v1/${id}.jpg`,
  tags,
  created_at: new Date().toISOString(),
});

function harness(assets: TempAsset[]) {
  const live = new Map(assets.map((a) => [a.public_id, a]));
  const destroyed: string[] = [];
  const store: TempImageStore = {
    get: async (id) => live.get(id) ?? null,
    destroy: async (id) => {
      destroyed.push(id);
      return live.delete(id) ? "ok" : "not found";
    },
    list: async () => ({ assets: [] }),
  };
  const states: RoomState[] = [];
  const emitter = {
    emit: (event: string, payload: unknown) => {
      if (event === E.RoomState) states.push(payload as RoomState);
      return true;
    },
    except: () => emitter,
    get volatile() {
      return emitter;
    },
  };
  const io = { to: () => emitter, sockets: { sockets: new Map() } } as unknown as AppServer;
  const rooms = new RoomManager(io, {
    playerGraceMs: 60_000,
    emptyRoomCloseMs: 50,
    tempImages: new TempImages(store, { log: () => {}, warn: () => {}, error: () => {} }),
  });
  const socket = (userId: string) =>
    ({
      id: `s-${userId}`,
      data: { userId, name: userId, image: null, roomCode: CODE },
      disconnected: false,
      join: async () => {},
    }) as unknown as AppSocket;
  const host = socket("host");
  const guest = socket("guest");
  const settled = () => new Promise((r) => setTimeout(r, 5));
  const lastSettings = () => states.at(-1)!.settings as { image: Record<string, unknown> };
  return { rooms, host, guest, live, destroyed, states, settled, lastSettings };
}

const upload = (n: number, extra: Record<string, unknown> = {}) => ({
  pieceCount: 12,
  image: { source: "upload", url: "https://example.com/forged.jpg", publicId: ID(n), width: 1, height: 1, ...extra },
});

beforeEach(() => {
  db.room = { status: "LOBBY", settings: { pieceCount: 12 } };
  db.writes = [];
});

describe("uploads in room:settings", () => {
  it("accepts a checked upload, with Cloudinary's url and size instead of the browser's", async () => {
    const h = harness([asset(ID(1))]);
    await h.rooms.join(h.host, CODE);
    expect(await h.rooms.updateSettings(h.host, upload(1))).toEqual({ ok: true });
    expect(h.lastSettings().image).toEqual({
      source: "upload",
      publicId: ID(1),
      url: `https://res.cloudinary.com/demo/image/upload/v1/${ID(1)}.jpg`,
      width: 3024,
      height: 4032,
    });
  });

  it("rejects a forged publicId, another room's photo and an outside URL", async () => {
    const h = harness([asset(ID(2), ["temp", "room_ZZZZZZ"])]);
    await h.rooms.join(h.host, CODE);
    expect(await h.rooms.updateSettings(h.host, upload(99))).toMatchObject({ ok: false });
    expect(await h.rooms.updateSettings(h.host, upload(2))).toMatchObject({ ok: false, error: /this room/ });
    const outside = { pieceCount: 12, image: { source: "upload", url: "https://evil.example.com/x.jpg", publicId: "x/y" } };
    expect(await h.rooms.updateSettings(h.host, outside)).toMatchObject({ ok: false });
    expect(h.states.every((s) => (s.settings as { image?: { source: string } }).image?.source !== "upload")).toBe(true);
  });

  it("only the host can set an upload", async () => {
    const h = harness([asset(ID(1))]);
    await h.rooms.join(h.host, CODE);
    await h.rooms.join(h.guest, CODE);
    expect(await h.rooms.updateSettings(h.guest, upload(1))).toMatchObject({ ok: false, error: /host/ });
  });

  it("deletes the previous upload when the host swaps it for another photo or a poster", async () => {
    const h = harness([asset(ID(1)), asset(ID(2))]);
    await h.rooms.join(h.host, CODE);
    await h.rooms.updateSettings(h.host, upload(1));
    // Changing another setting keeps the same photo and deletes nothing.
    await h.rooms.updateSettings(h.host, { ...upload(1), pieceCount: 24 });
    expect(h.destroyed).toEqual([]);
    await h.rooms.updateSettings(h.host, upload(2));
    await h.settled();
    expect(h.destroyed).toEqual([ID(1)]);
    await h.rooms.updateSettings(h.host, { pieceCount: 12, image: { source: "poster", slug: firstPoster().slug } });
    await h.settled();
    expect(h.destroyed).toEqual([ID(1), ID(2)]);
    expect(h.live.size).toBe(0);
  });

  it("deletes the photo at game over, clears it from the settings (memory and Neon), and Play again resets to the first poster", async () => {
    const h = harness([asset(ID(1))]);
    await h.rooms.join(h.host, CODE);
    await h.rooms.updateSettings(h.host, upload(1));
    expect(await h.rooms.start(h.host)).toEqual({ ok: true });
    // End the running game through its context, as the jigsaw does.
    const game = (h.rooms as unknown as { rooms: Map<string, { game: { ctx: { endGame: (s: unknown[]) => void } } }> }).rooms
      .get(CODE)!.game;
    game.ctx.endGame([]);
    await h.settled();
    expect(h.destroyed).toEqual([ID(1)]);
    const cleared = { source: "upload", url: null, publicId: null, width: null, height: null };
    expect(h.lastSettings().image).toEqual(cleared);
    expect(db.writes.find((w) => w.fn === "saveGameResults")?.settings?.image).toEqual(cleared);
    // A deleted photo can't be played again.
    expect(await h.rooms.start(h.host)).toMatchObject({ ok: false, error: /new photo or poster/ });

    expect(await h.rooms.playAgain(h.host)).toEqual({ ok: true });
    expect(h.lastSettings().image).toEqual({ source: "poster", slug: firstPoster().slug });
    expect(h.states.at(-1)!.hostNotice).toBe("Pick a new photo or poster");
    await h.rooms.updateSettings(h.host, { pieceCount: 48, image: { source: "poster", slug: firstPoster().slug } });
    expect(h.states.at(-1)!.hostNotice).toBeNull();
  });

  it("deletes the photo when the room is abandoned and closes", async () => {
    const h = harness([asset(ID(1))]);
    await h.rooms.join(h.host, CODE);
    await h.rooms.updateSettings(h.host, upload(1));
    h.rooms.leave(h.host);
    // The new host (the guest) leaves too: the room is empty.
    h.rooms.leave(h.guest);
    expect(h.destroyed).toEqual([]);
    await new Promise((r) => setTimeout(r, 120)); // emptyRoomCloseMs is 50 ms here
    expect(h.destroyed).toEqual([ID(1)]);
    expect(db.writes.find((w) => w.fn === "markFinished")?.settings?.image).toMatchObject({ url: null, publicId: null });
  });

  it("deletes a photo left by a game the server lost in a restart", async () => {
    db.room = { status: "PLAYING", settings: upload(1) };
    const h = harness([asset(ID(1))]);
    await h.rooms.join(h.host, CODE);
    await h.settled();
    expect(h.destroyed).toEqual([ID(1)]);
    expect(db.writes.find((w) => w.fn === "markLobby")?.settings?.image).toMatchObject({ url: null, publicId: null });
  });
});
