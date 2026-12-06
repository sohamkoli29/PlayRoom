import "server-only";
import { randomBytes } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import {
  TEMP_UPLOAD_FOLDER,
  TEMP_UPLOAD_TAG,
  UPLOAD_FORMATS,
  roomUploadTag,
  type UploadSignResponse,
} from "@playroom/shared";

// Cloudinary holds temporary gallery photos only (doc: "Temporary uploads").
// The API secret stays on the server: the browser gets a signature for one
// upload with fixed parameters, and uploads straight to Cloudinary with it.

/** True when all three Cloudinary env vars are set. */
export function cloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET,
  );
}

function configure() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

/**
 * Newer Cloudinary accounts use "dynamic folders", where a public id's path no
 * longer decides the Media Library folder. The upload then also sets
 * asset_folder, so the file shows up in playroom/temp either way. Asked once.
 */
let folderMode: Promise<"fixed" | "dynamic"> | null = null;
function getFolderMode(): Promise<"fixed" | "dynamic"> {
  folderMode ??= cloudinary.api
    .config({ settings: true })
    .then((res) => (res.settings?.folder_mode === "dynamic" ? "dynamic" : "fixed") as "fixed" | "dynamic")
    .catch((error: unknown) => {
      folderMode = null; // ask again next time
      // Never log the error object: its request_options.auth holds the API key and secret.
      console.warn(`[uploads] couldn't read the Cloudinary folder mode (${errorText(error)}); assuming fixed`);
      return "fixed" as const;
    });
  return folderMode;
}

/**
 * Signed parameters for one upload into playroom/temp/, tagged temp and
 * room_<code>, jpg/png/webp only. The public id is chosen here (with the room
 * code in it) so the browser can't pick another name or folder.
 */
export async function signTempUpload(code: string): Promise<UploadSignResponse> {
  configure();
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME!;
  const publicId = `${TEMP_UPLOAD_FOLDER}/${code.toLowerCase()}_${randomBytes(9).toString("base64url").replace(/-/g, "_")}`;
  const params: Record<string, string> = {
    timestamp: String(Math.floor(Date.now() / 1000)),
    public_id: publicId,
    tags: [TEMP_UPLOAD_TAG, roomUploadTag(code)].join(","),
    allowed_formats: UPLOAD_FORMATS.join(","),
  };
  if ((await getFolderMode()) === "dynamic") params.asset_folder = TEMP_UPLOAD_FOLDER;
  const signature = cloudinary.utils.api_sign_request(params, process.env.CLOUDINARY_API_SECRET!);
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    publicId,
    fields: { ...params, signature, api_key: process.env.CLOUDINARY_API_KEY! },
  };
}

/** HTTP code and message of a Cloudinary SDK error, without the credentials it carries. */
function errorText(error: unknown): string {
  const e = error as {
    message?: unknown;
    http_code?: unknown;
    error?: { message?: unknown; http_code?: unknown };
  } | null;
  const code = e?.error?.http_code ?? e?.http_code;
  const message = String(e?.error?.message ?? e?.message ?? "unknown error").slice(0, 200);
  return typeof code === "number" ? `${code} ${message}` : message;
}
