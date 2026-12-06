"use client";

import { useRef, useState } from "react";
import { Check, ImagePlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { POSTERS, cloudinaryFillUrl, type AckResponse, type PuzzleImage } from "@playroom/shared";
import { cn } from "@/lib/utils";
import { PHOTO_ACCEPT, preparePhoto, uploadPhoto } from "./upload-photo";

type Props = {
  code: string;
  image: PuzzleImage;
  /** Host in the lobby: can pick. Everyone else just sees the choice, live. */
  editable: boolean;
  disabled?: boolean;
  onPick?: (image: PuzzleImage) => Promise<AckResponse>;
};

type UploadState = { stage: "preparing" } | { stage: "uploading"; progress: number } | { stage: "checking" } | null;

/**
 * The puzzle picture: a grid of default posters plus, for the host, an
 * "Upload from gallery" tile. An uploaded photo is temporary (deleted when the
 * game ends) and shows as its own tile while it is the room's picture.
 */
export function ImagePicker({ code, image, editable, disabled, onPick }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<UploadState>(null);
  const busy = upload !== null;
  const canPick = editable && !disabled && !busy && Boolean(onPick);

  async function pick(next: PuzzleImage) {
    if (!onPick) return;
    const result = await onPick(next);
    if (!result.ok) toast.error(result.error);
  }

  async function onFile(file: File | undefined) {
    if (!file || !onPick) return;
    try {
      setUpload({ stage: "preparing" });
      const photo = await preparePhoto(file);
      setUpload({ stage: "uploading", progress: 0 });
      const uploaded = await uploadPhoto(code, photo, (progress) => setUpload({ stage: "uploading", progress }));
      // The game server checks it with Cloudinary before anyone sees it.
      setUpload({ stage: "checking" });
      const result = await onPick({ source: "upload", ...uploaded });
      if (!result.ok) toast.error(result.error);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUpload(null);
      if (input.current) input.current.value = "";
    }
  }

  const uploaded = image.source === "upload" && image.url ? image.url : null;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Puzzle picture">
        {POSTERS.map((poster) => {
          const selected = image.source === "poster" && image.slug === poster.slug;
          return (
            <Tile
              key={poster.slug}
              label={poster.title}
              selected={selected}
              disabled={!canPick}
              onClick={() => !selected && void pick({ source: "poster", slug: poster.slug })}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- tiny static thumbnails */}
              <img src={poster.thumb} alt="" className="size-full object-cover" loading="lazy" />
            </Tile>
          );
        })}

        {uploaded && (
          <Tile label="Your photo" selected disabled={!canPick}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary does the resizing */}
            <img
              src={cloudinaryFillUrl(uploaded, 300, 300)}
              alt=""
              className="size-full object-cover"
              crossOrigin="anonymous"
            />
          </Tile>
        )}

        {editable && (
          <button
            type="button"
            disabled={!canPick}
            onClick={() => input.current?.click()}
            aria-label={busy ? uploadLabel(upload) : "Upload from gallery"}
            title="Upload from gallery. The photo is deleted when the game ends."
            className={cn(
              "flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed p-1 text-center text-[11px] leading-tight text-muted-foreground transition-colors",
              canPick && "hover:border-primary hover:text-foreground",
              !canPick && "opacity-70",
            )}
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            <span className="font-medium">{busy ? uploadLabel(upload) : "Upload photo"}</span>
            {upload?.stage === "uploading" && (
              <span className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                <span
                  className="block h-full bg-primary transition-[width]"
                  style={{ width: `${Math.round(upload.progress * 100)}%` }}
                />
              </span>
            )}
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept={PHOTO_ACCEPT}
          className="hidden"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>
      {editable && <p className="text-xs text-muted-foreground">Uploaded photos are deleted when the game ends.</p>}
    </div>
  );
}

function uploadLabel(state: UploadState) {
  if (!state) return "";
  if (state.stage === "preparing") return "Preparing…";
  if (state.stage === "checking") return "Checking…";
  return `Uploading ${Math.round(state.progress * 100)}%`;
}

function Tile({
  label,
  selected,
  disabled,
  onClick,
  children,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      title={label}
      disabled={disabled && !selected}
      onClick={disabled ? undefined : onClick}
      className={cn(
        "relative aspect-square overflow-hidden rounded-lg border-2 bg-muted transition",
        selected ? "border-primary ring-2 ring-primary/40" : "border-transparent",
        !disabled && !selected && "hover:border-primary/50",
        disabled && !selected && "opacity-60",
        disabled && "cursor-default",
      )}
    >
      {children}
      <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1.5 py-0.5 text-left text-[11px] text-white">
        {label}
      </span>
      {selected && (
        <span className="absolute top-1 right-1 rounded-full bg-primary p-0.5 text-primary-foreground">
          <Check className="size-3" />
        </span>
      )}
    </button>
  );
}
