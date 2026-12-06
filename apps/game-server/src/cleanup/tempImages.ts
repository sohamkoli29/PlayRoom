import { v2 as cloudinary } from "cloudinary";
import {
  TEMP_UPLOAD_FOLDER,
  TEMP_UPLOAD_TAG,
  UPLOAD_FORMATS,
  UPLOAD_SERVER_MAX_BYTES,
  isTempPublicId,
  roomUploadTag,
} from "@playroom/shared";

// Temporary gallery photos (doc: "Game 1: Co-op Jigsaw → Temporary uploads").
// The game server is the one place that checks an upload belongs to a room and
// deletes it: at game over, when the host swaps the image, when the room
// closes, and in an hourly sweep of anything older than 6 hours.

/** What a checked upload resolves to; url/width/height come from Cloudinary, not the browser. */
export type VerifiedUpload = { publicId: string; url: string; width: number; height: number };

export type DeleteReason = "game over" | "image swapped" | "room closed" | "server restarted" | "unused" | "sweep";

/** A Cloudinary asset as the Admin API describes it (only the fields used here). */
export type TempAsset = {
  public_id: string;
  resource_type?: string;
  type?: string;
  format?: string;
  bytes?: number;
  width?: number;
  height?: number;
  secure_url?: string;
  tags?: string[];
  created_at?: string;
};

/** The Cloudinary calls this module needs; tests pass a fake. */
export interface TempImageStore {
  /** The asset, or null if there is none with that id. */
  get(publicId: string): Promise<TempAsset | null>;
  /** Deletes the asset and invalidates CDN copies. Resolves to Cloudinary's result ("ok" or "not found"). */
  destroy(publicId: string): Promise<string>;
  /** One page of uploads whose public id starts with `prefix`. */
  list(prefix: string, cursor?: string): Promise<{ assets: TempAsset[]; next?: string }>;
}

type Log = Pick<Console, "log" | "warn" | "error">;
type Result = { ok: true; upload: VerifiedUpload } | { ok: false; error: string };

export class TempImages {
  constructor(
    private readonly store: TempImageStore | null,
    private readonly log: Log = console,
  ) {}

  /** False when Cloudinary isn't configured: uploads are refused, nothing to delete. */
  get enabled() {
    return this.store !== null;
  }

  /**
   * Checks an upload the host wants to use: it must exist in playroom/temp/,
   * be tagged temp and room_<code>, be a jpg/png/webp image, and not be huge.
   * Anything else (a forged id, another room's photo, an outside URL) is refused.
   */
  async verify(publicId: string, roomCode: string): Promise<Result> {
    if (!this.store) return { ok: false, error: "Photo uploads aren't set up on the game server" };
    if (!isTempPublicId(publicId)) return { ok: false, error: "That isn't a PlayRoom upload" };
    let asset: TempAsset | null;
    try {
      asset = await this.store.get(publicId);
    } catch (error) {
      this.log.error(`[temp-images] couldn't look up ${publicId}: ${cloudinaryErrorText(error)}`);
      return { ok: false, error: "Couldn't check the photo with Cloudinary, please try again" };
    }
    const tags = asset?.tags ?? [];
    if (!asset || asset.public_id !== publicId) return { ok: false, error: "That photo doesn't exist" };
    if (!tags.includes(TEMP_UPLOAD_TAG) || !tags.includes(roomUploadTag(roomCode))) {
      return { ok: false, error: "That photo wasn't uploaded for this room" };
    }
    if ((asset.resource_type ?? "image") !== "image" || (asset.type ?? "upload") !== "upload") {
      return { ok: false, error: "That upload isn't a photo" };
    }
    if (!(UPLOAD_FORMATS as readonly string[]).includes(asset.format ?? "")) {
      return { ok: false, error: "Photos must be JPG, PNG or WebP" };
    }
    if ((asset.bytes ?? 0) > UPLOAD_SERVER_MAX_BYTES) return { ok: false, error: "That photo is too big" };
    const { width, height, secure_url: url } = asset;
    if (!width || !height || !url?.startsWith("https://res.cloudinary.com/")) {
      return { ok: false, error: "Cloudinary didn't describe that photo" };
    }
    return { ok: true, upload: { publicId, url, width, height } };
  }

  /** Deletes one upload (with CDN invalidation). Returns true if it's gone (or was already). */
  async delete(publicId: string, reason: DeleteReason, roomCode?: string): Promise<boolean> {
    if (!this.store || !isTempPublicId(publicId)) return false;
    const where = roomCode ? `, room ${roomCode}` : "";
    try {
      const result = await this.store.destroy(publicId);
      if (result === "ok" || result === "not found") {
        this.log.log(
          `[temp-images] deleted ${publicId} (${reason}${where})${result === "not found" ? ", already gone" : ""}`,
        );
        return true;
      }
      this.log.warn(`[temp-images] delete of ${publicId} (${reason}${where}) returned "${result}"`);
      return false;
    } catch (error) {
      // The sweep retries anything left behind.
      this.log.error(`[temp-images] couldn't delete ${publicId} (${reason}${where}): ${cloudinaryErrorText(error)}`);
      return false;
    }
  }

  /** Deletes every temporary upload older than `maxAgeMs`. Returns how many were deleted. */
  async sweep(maxAgeMs: number, now = Date.now()): Promise<number> {
    if (!this.store) return 0;
    let deleted = 0;
    let cursor: string | undefined;
    const old: string[] = [];
    try {
      do {
        const page = await this.store.list(`${TEMP_UPLOAD_FOLDER}/`, cursor);
        for (const asset of page.assets) {
          const created = asset.created_at ? Date.parse(asset.created_at) : NaN;
          if (Number.isFinite(created) && now - created >= maxAgeMs) old.push(asset.public_id);
        }
        cursor = page.next;
      } while (cursor);
    } catch (error) {
      this.log.error(`[temp-images] sweep couldn't list playroom/temp/: ${cloudinaryErrorText(error)}`);
    }
    for (const publicId of old) if (await this.delete(publicId, "sweep")) deleted++;
    this.log.log(`[temp-images] sweep done: ${deleted} deleted, ${old.length - deleted} failed`);
    return deleted;
  }

  /** Sweeps now, then every `intervalMs`. Returns a function that stops it. */
  startSweeper(intervalMs: number, maxAgeMs: number): () => void {
    if (!this.store) {
      this.log.warn("[temp-images] Cloudinary isn't configured: photo uploads are off, no sweep");
      return () => {};
    }
    let running = false;
    const run = async () => {
      if (running) return;
      running = true;
      try {
        await this.sweep(maxAgeMs);
      } finally {
        running = false;
      }
    };
    void run();
    const timer = setInterval(() => void run(), intervalMs);
    timer.unref();
    this.log.log(
      `[temp-images] sweeping playroom/temp/ every ${Math.round(intervalMs / 1000)} s for files older than ${Math.round(maxAgeMs / 1000)} s`,
    );
    return () => clearInterval(timer);
  }
}

/** The real Cloudinary store, or null when the env vars aren't all set. */
export function cloudinaryStore(config: {
  cloudName?: string;
  apiKey?: string;
  apiSecret?: string;
}): TempImageStore | null {
  const { cloudName, apiKey, apiSecret } = config;
  if (!cloudName || !apiKey || !apiSecret) return null;
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
  return {
    async get(publicId) {
      try {
        return (await cloudinary.api.resource(publicId, { resource_type: "image", type: "upload" })) as TempAsset;
      } catch (error) {
        if (httpCode(error) === 404) return null;
        throw error;
      }
    },
    async destroy(publicId) {
      const res = (await cloudinary.uploader.destroy(publicId, { invalidate: true, resource_type: "image" })) as {
        result?: string;
      };
      return res.result ?? "unknown";
    },
    async list(prefix, cursor) {
      const res = (await cloudinary.api.resources({
        resource_type: "image",
        type: "upload",
        prefix,
        max_results: 500,
        ...(cursor ? { next_cursor: cursor } : {}),
      })) as { resources?: TempAsset[]; next_cursor?: string };
      return { assets: res.resources ?? [], ...(res.next_cursor ? { next: res.next_cursor } : {}) };
    },
  };
}

/** The Cloudinary SDK rejects with { error: { http_code } } (or the object itself). */
function httpCode(error: unknown): number | undefined {
  const e = error as { http_code?: number; error?: { http_code?: number } } | null;
  return e?.error?.http_code ?? e?.http_code;
}

/**
 * A safe one-line description of a Cloudinary SDK error. Never log the error
 * object itself: its request_options.auth holds the API key and secret.
 */
export function cloudinaryErrorText(error: unknown): string {
  const e = error as {
    message?: unknown;
    http_code?: unknown;
    error?: { message?: unknown; http_code?: unknown };
  } | null;
  const code = e?.error?.http_code ?? e?.http_code;
  const raw = e?.error?.message ?? e?.message ?? "unknown error";
  const message = String(raw)
    .replace(/\d{6,}:[\w-]{10,}/g, "[redacted]")
    .slice(0, 200);
  return typeof code === "number" ? `${code} ${message}` : message;
}
