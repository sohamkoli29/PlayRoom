import { z } from "zod";
import { roomCodeSchema } from "./schemas/room.ts";

// Temporary gallery uploads (doc: "Game 1: Co-op Jigsaw → Temporary uploads").
// A photo lives in Cloudinary only for the game it was uploaded for, and never
// gets a database row: only the room's settings JSON points at it, and that
// reference is cleared once the file is deleted.

/** Every temporary upload's public id starts with this folder. */
export const TEMP_UPLOAD_FOLDER = "playroom/temp";
/** Tag on every temporary upload (the hourly sweep doesn't rely on it, but it helps in the Media Library). */
export const TEMP_UPLOAD_TAG = "temp";
/** The tag that ties an upload to one room. */
export const roomUploadTag = (code: string) => `room_${code}`;
/** Formats Cloudinary accepts for these uploads (the browser converts HEIC to JPEG first). */
export const UPLOAD_FORMATS = ["jpg", "png", "webp"] as const;
/** The browser compresses photos to at most this many pixels on the long side... */
export const UPLOAD_MAX_PX = 2048;
/** ...and under this size. */
export const UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
/** The game server rejects anything bigger than this (some slack over the browser's limit). */
export const UPLOAD_SERVER_MAX_BYTES = 3 * 1024 * 1024;
/** Uploaded puzzles are cut at 4:3 (or 3:4 for portrait photos), this long. */
export const UPLOAD_PUZZLE_LONG_SIDE = 1600;
/** The safety-net sweep deletes temporary uploads older than this. */
export const TEMP_UPLOAD_MAX_AGE_MS = 6 * 60 * 60 * 1000;

/** True for a public id inside the temporary folder (no tricks like "../"). */
export function isTempPublicId(publicId: string): boolean {
  return (
    publicId.startsWith(`${TEMP_UPLOAD_FOLDER}/`) &&
    /^[A-Za-z0-9_\-/]+$/.test(publicId) &&
    !publicId.split("/").some((part) => part === "" || part === "." || part === "..")
  );
}

/** The puzzle size for an uploaded photo: 4:3 landscape or 3:4 portrait. */
export function uploadPuzzleSize(width: number, height: number): { width: number; height: number } {
  const long = UPLOAD_PUZZLE_LONG_SIDE;
  const short = (long * 3) / 4;
  return height > width ? { width: short, height: long } : { width: long, height: short };
}

/**
 * The Cloudinary delivery URL that crops a photo to the puzzle's size:
 * c_fill (centre crop to the exact size), q_auto and f_auto. `secureUrl` is
 * Cloudinary's own https://res.cloudinary.com/<cloud>/image/upload/... URL.
 */
export function cloudinaryFillUrl(secureUrl: string, width: number, height: number): string {
  const marker = "/image/upload/";
  const at = secureUrl.indexOf(marker);
  if (at < 0) return secureUrl;
  const transform = `c_fill,w_${Math.round(width)},h_${Math.round(height)},q_auto,f_auto`;
  return `${secureUrl.slice(0, at + marker.length)}${transform}/${secureUrl.slice(at + marker.length)}`;
}

// ---------- POST /api/uploads/sign ----------

export const uploadSignRequestSchema = z.object({ code: roomCodeSchema });
export type UploadSignRequest = z.input<typeof uploadSignRequestSchema>;

/**
 * Everything the browser needs to upload one photo straight to Cloudinary.
 * `fields` are posted as they are (plus `file`); they're all covered by the signature.
 */
export type UploadSignResponse = {
  uploadUrl: string;
  publicId: string;
  fields: Record<string, string>;
};
