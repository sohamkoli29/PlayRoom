import { afterEach, describe, expect, it, vi } from "vitest";
import { TempImages, cloudinaryErrorText, type TempAsset, type TempImageStore } from "../src/cleanup/tempImages.ts";

const HOUR = 60 * 60 * 1000;

/** An in-memory stand-in for Cloudinary. */
function fakeStore(assets: TempAsset[]) {
  const live = new Map(assets.map((a) => [a.public_id, a]));
  const destroyed: string[] = [];
  const store: TempImageStore = {
    get: async (id) => live.get(id) ?? null,
    destroy: async (id) => {
      destroyed.push(id);
      return live.delete(id) ? "ok" : "not found";
    },
    // Two pages, to exercise the cursor.
    list: async (prefix, cursor) => {
      const all = [...live.values()].filter((a) => a.public_id.startsWith(prefix));
      const start = cursor ? Number(cursor) : 0;
      const page = all.slice(start, start + 2);
      return { assets: page, ...(start + 2 < all.length ? { next: String(start + 2) } : {}) };
    },
  };
  return { store, live, destroyed };
}

const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };

const photo = (id: string, extra: Partial<TempAsset> = {}): TempAsset => ({
  public_id: id,
  resource_type: "image",
  type: "upload",
  format: "jpg",
  bytes: 900_000,
  width: 3024,
  height: 4032,
  secure_url: `https://res.cloudinary.com/demo/image/upload/v1/${id}.jpg`,
  tags: ["temp", "room_ABCDEF"],
  created_at: new Date().toISOString(),
  ...extra,
});

afterEach(() => vi.useRealTimers());

describe("TempImages.verify", () => {
  it("accepts a photo in playroom/temp/ tagged for this room, with Cloudinary's own url and size", async () => {
    const { store } = fakeStore([photo("playroom/temp/abcdef_1")]);
    const t = new TempImages(store, quiet);
    const result = await t.verify("playroom/temp/abcdef_1", "ABCDEF");
    expect(result).toEqual({
      ok: true,
      upload: {
        publicId: "playroom/temp/abcdef_1",
        url: "https://res.cloudinary.com/demo/image/upload/v1/playroom/temp/abcdef_1.jpg",
        width: 3024,
        height: 4032,
      },
    });
  });

  it("rejects forged ids, other folders, other rooms, missing tags, wrong formats and outside URLs", async () => {
    const { store } = fakeStore([
      photo("playroom/temp/other_room", { tags: ["temp", "room_ZZZZZZ"] }),
      photo("playroom/temp/untagged", { tags: [] }),
      photo("playroom/temp/gif", { format: "gif" }),
      photo("playroom/temp/huge", { bytes: 50_000_000 }),
      photo("playroom/temp/elsewhere", { secure_url: "https://evil.example.com/x.jpg" }),
      photo("somewhere/else", {}),
      photo("playroom/temp/video", { resource_type: "video" }),
    ]);
    const t = new TempImages(store, quiet);
    const refused = async (id: string) => {
      const r = await t.verify(id, "ABCDEF");
      expect(r.ok, id).toBe(false);
      return r.ok ? "" : r.error;
    };
    expect(await refused("playroom/temp/does_not_exist")).toMatch(/doesn't exist/);
    expect(await refused("playroom/temp/other_room")).toMatch(/this room/);
    expect(await refused("playroom/temp/untagged")).toMatch(/this room/);
    expect(await refused("playroom/temp/gif")).toMatch(/JPG, PNG or WebP/);
    expect(await refused("playroom/temp/huge")).toMatch(/too big/);
    expect(await refused("playroom/temp/elsewhere")).toBeTruthy();
    expect(await refused("somewhere/else")).toMatch(/isn't a PlayRoom upload/);
    expect(await refused("playroom/temp/../secret")).toMatch(/isn't a PlayRoom upload/);
    expect(await refused("https://evil.example.com/cat.jpg")).toMatch(/isn't a PlayRoom upload/);
    expect(await refused("playroom/temp/video")).toMatch(/isn't a photo/);
  });

  it("refuses everything when Cloudinary isn't configured", async () => {
    const t = new TempImages(null, quiet);
    expect(t.enabled).toBe(false);
    expect(await t.verify("playroom/temp/a", "ABCDEF")).toMatchObject({ ok: false });
    expect(await t.delete("playroom/temp/a", "game over")).toBe(false);
  });
});

describe("TempImages.delete", () => {
  it("deletes and logs, treats 'not found' as done, and never deletes outside playroom/temp/", async () => {
    const log = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const { store, destroyed } = fakeStore([photo("playroom/temp/a")]);
    const t = new TempImages(store, log);
    expect(await t.delete("playroom/temp/a", "game over", "ABCDEF")).toBe(true);
    expect(log.log).toHaveBeenCalledWith("[temp-images] deleted playroom/temp/a (game over, room ABCDEF)");
    expect(await t.delete("playroom/temp/a", "image swapped")).toBe(true);
    expect(await t.delete("posters/keep-me", "sweep")).toBe(false);
    expect(destroyed).toEqual(["playroom/temp/a", "playroom/temp/a"]);
  });

  it("survives a Cloudinary error (the sweep retries later)", async () => {
    const { store } = fakeStore([]);
    store.destroy = async () => {
      throw new Error("network down");
    };
    const t = new TempImages(store, quiet);
    expect(await t.delete("playroom/temp/a", "room closed")).toBe(false);
  });
});

describe("TempImages sweep", () => {
  it("deletes only uploads older than the limit, across pages", async () => {
    const now = Date.parse("2026-12-06T12:00:00Z");
    const ago = (ms: number) => new Date(now - ms).toISOString();
    const { store, live } = fakeStore([
      photo("playroom/temp/old1", { created_at: ago(7 * HOUR) }),
      photo("playroom/temp/new1", { created_at: ago(1 * HOUR) }),
      photo("playroom/temp/old2", { created_at: ago(6 * HOUR) }),
      photo("playroom/temp/new2", { created_at: ago(5 * HOUR) }),
      photo("playroom/temp/old3", { created_at: ago(30 * HOUR) }),
    ]);
    const t = new TempImages(store, quiet);
    expect(await t.sweep(6 * HOUR, now)).toBe(3);
    expect([...live.keys()].sort()).toEqual(["playroom/temp/new1", "playroom/temp/new2"]);
  });

  it("runs on start and then on every interval (short test interval)", async () => {
    vi.useFakeTimers();
    const start = Date.now();
    const { store, live } = fakeStore([photo("playroom/temp/a", { created_at: new Date(start).toISOString() })]);
    const t = new TempImages(store, quiet);
    const stop = t.startSweeper(1_000, 2_500);
    await vi.advanceTimersByTimeAsync(10);
    expect(live.size).toBe(1); // too young on the startup sweep
    await vi.advanceTimersByTimeAsync(2_000);
    expect(live.size).toBe(1); // 2 s old after the 2nd tick
    await vi.advanceTimersByTimeAsync(1_000);
    expect(live.size).toBe(0); // 3 s old: gone
    stop();
  });
});

describe("Cloudinary error logging", () => {
  // The SDK's error carries request_options.auth = "<api key>:<api secret>".
  const sdkError = {
    request_options: { hostname: "api.cloudinary.com", auth: "123456789012345:SECRETsecretSECRET_x" },
    error: { message: "cloud_name mismatch", http_code: 401 },
  };

  it("describes an SDK error by code and message only", () => {
    expect(cloudinaryErrorText(sdkError)).toBe("401 cloud_name mismatch");
    expect(cloudinaryErrorText(new Error("socket hang up"))).toBe("socket hang up");
  });

  it("never logs the key or secret from a failed lookup, delete or sweep", async () => {
    const lines: string[] = [];
    const log = {
      log: () => {},
      warn: (...a: unknown[]) => lines.push(a.map(String).join(" ")),
      error: (...a: unknown[]) => lines.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ")),
    };
    const failing: TempImageStore = {
      get: () => Promise.reject(sdkError),
      destroy: () => Promise.reject(sdkError),
      list: () => Promise.reject(sdkError),
    };
    const temp = new TempImages(failing, log);
    await temp.verify("playroom/temp/abc123_x", "ABC123");
    await temp.delete("playroom/temp/abc123_x", "game over", "ABC123");
    await temp.sweep(1000);
    expect(lines.length).toBe(3);
    for (const line of lines) {
      expect(line).toContain("401 cloud_name mismatch");
      expect(line).not.toContain("SECRETsecretSECRET_x");
      expect(line).not.toContain("123456789012345");
    }
  });
});
