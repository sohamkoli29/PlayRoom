import {
  UPLOAD_MAX_BYTES,
  UPLOAD_MAX_PX,
  type UploadSignResponse,
} from "@playroom/shared";
import { postJson } from "@/lib/post-json";

/** File types the "Upload from gallery" tile accepts (HEIC is converted to JPEG here). */
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";

export type PreparedPhoto = { blob: Blob; width: number; height: number };
export type UploadedPhoto = { publicId: string; url: string; width: number; height: number };

const isHeicFile = (file: File) =>
  /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);

/**
 * Gets a phone photo ready for a temporary upload, in the browser:
 * HEIC → JPEG (lazy-loaded decoder), EXIF orientation applied, at most
 * 2048 px on the long side, and a JPEG under 2 MB.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const heic = isHeicFile(file);
  if (!heic && !/^image\/(jpeg|png|webp)$/i.test(file.type)) {
    throw new Error("Pick a JPG, PNG, WebP or HEIC photo");
  }
  let source: Blob = file;
  if (heic) {
    // libheif in WebAssembly: only downloaded when someone picks a HEIC photo.
    const { heicTo } = await import("heic-to/next");
    source = await heicTo({ blob: file, type: "image/jpeg", quality: 0.92 });
  }

  const bitmap = await decode(source);
  try {
    const scale = Math.min(1, UPLOAD_MAX_PX / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser can't resize photos");
    // Transparent PNGs become white, not black, as JPEGs.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);
    for (let quality = 0.9; quality >= 0.4; quality -= 0.1) {
      const blob = await toBlob(canvas, quality);
      if (blob.size <= UPLOAD_MAX_BYTES) return { blob, width, height };
    }
    throw new Error("That photo is too detailed to shrink under 2 MB");
  } finally {
    if ("close" in bitmap) bitmap.close();
  }
}

/** Decodes with the EXIF orientation applied, so portrait phone photos stand up. */
async function decode(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(blob, { imageOrientation: "from-image" });
    } catch {
      // Fall through: older Safari can't decode some files this way.
    }
  }
  // <img> applies EXIF orientation by default (CSS image-orientation: from-image).
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error("This browser can't open that photo");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't compress the photo"))), "image/jpeg", quality),
  );
}

/**
 * Uploads a prepared photo straight to Cloudinary with a signature from
 * POST /api/uploads/sign (host of a lobby only). `onProgress` gets 0–1.
 */
export async function uploadPhoto(
  code: string,
  photo: PreparedPhoto,
  onProgress: (fraction: number) => void,
): Promise<UploadedPhoto> {
  const signed = await postJson<UploadSignResponse>("/api/uploads/sign", { code });
  if (!signed.ok) throw new Error(signed.error);
  const form = new FormData();
  for (const [key, value] of Object.entries(signed.data.fields)) form.append(key, value);
  form.append("file", photo.blob, "photo.jpg");

  const body = await new Promise<Record<string, unknown>>((resolve, reject) => {
    // XHR rather than fetch: it reports upload progress.
    const xhr = new XMLHttpRequest();
    xhr.open("POST", signed.data.uploadUrl);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () => reject(new Error("Upload failed, check your connection"));
    xhr.onload = () => {
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(xhr.responseText) as Record<string, unknown>;
      } catch {
        // handled below
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(json);
      else {
        const message = (json.error as { message?: string } | undefined)?.message;
        reject(new Error(message ? `Cloudinary: ${message}` : `Upload failed (${xhr.status})`));
      }
    };
    xhr.send(form);
  });
  onProgress(1);
  const { public_id, secure_url, width, height } = body;
  if (typeof public_id !== "string" || typeof secure_url !== "string") throw new Error("Cloudinary's answer was incomplete");
  return {
    publicId: public_id,
    url: secure_url,
    width: typeof width === "number" ? width : photo.width,
    height: typeof height === "number" ? height : photo.height,
  };
}
