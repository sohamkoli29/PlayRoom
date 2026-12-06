"use client";

import { useMemo } from "react";
import { puzzleOutlineSvg, samplePieceSvg } from "@playroom/jigsaw-core";
import {
  cloudinaryFillUrl,
  posterOrDefault,
  uploadPuzzleSize,
  type JigsawSettings,
  type PuzzleImage,
} from "@playroom/shared";
import { cn } from "@/lib/utils";

/** One sample piece, drawn by jigsaw-core with these settings. */
export function PiecePreview({
  knobStyle,
  cutStyle,
  knobsPerEdge,
  className,
}: Pick<JigsawSettings, "knobStyle" | "cutStyle" | "knobsPerEdge"> & { className?: string }) {
  const shape = useMemo(() => samplePieceSvg(knobStyle, cutStyle, knobsPerEdge), [knobStyle, cutStyle, knobsPerEdge]);
  return (
    <svg viewBox={shape.viewBox} className={cn("size-12", className)} aria-hidden>
      <path d={shape.d} className="fill-primary/15 stroke-foreground" strokeWidth={4} strokeLinejoin="round" />
    </svg>
  );
}

/** A row of choices, each shown as its sample piece (knob shapes or cut styles). */
export function ShapeChoices<T extends string>({
  options,
  value,
  labels,
  disabled,
  preview,
  onChange,
  label,
}: {
  options: readonly T[];
  value: T;
  labels: Record<T, string>;
  disabled?: boolean;
  preview: (option: T) => Pick<JigsawSettings, "knobStyle" | "cutStyle" | "knobsPerEdge">;
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {options.map((option) => {
        const selected = option === value;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => !selected && onChange(option)}
            className={cn(
              "flex w-[4.6rem] flex-col items-center gap-0.5 rounded-lg border-2 p-1 text-[11px] leading-tight transition-colors",
              selected ? "border-primary bg-primary/5 font-medium" : "border-transparent text-muted-foreground",
              !disabled && !selected && "hover:border-primary/40",
              disabled && "opacity-60",
            )}
          >
            <PiecePreview {...preview(option)} />
            <span className="text-center">{labels[option]}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The picture the puzzle will use, its size, and a preview-size URL. */
export function puzzlePicture(image: PuzzleImage): { src: string; width: number; height: number } | null {
  if (image.source === "upload") {
    if (!image.url || !image.width || !image.height) return null;
    const size = uploadPuzzleSize(image.width, image.height);
    return { src: cloudinaryFillUrl(image.url, size.width / 2, size.height / 2), ...size };
  }
  const poster = posterOrDefault(image.slug);
  return { src: poster.file, width: poster.width, height: poster.height };
}

/** The chosen picture with every cut line of the chosen settings drawn over it. */
export function CutOverlayPreview({ settings }: { settings: JigsawSettings }) {
  const picture = puzzlePicture(settings.image);
  const { pieceCount, knobStyle, cutStyle, knobsPerEdge } = settings;
  const outline = useMemo(
    () =>
      picture
        ? puzzleOutlineSvg({
            imageWidth: picture.width,
            imageHeight: picture.height,
            pieceCount,
            knobStyle,
            cutStyle,
            knobsPerEdge,
          })
        : null,
    [picture?.width, picture?.height, pieceCount, knobStyle, cutStyle, knobsPerEdge], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (!picture || !outline) return null;
  const portrait = picture.height > picture.width;
  return (
    <figure className="flex flex-col items-center gap-1">
      <div
        className={cn("relative overflow-hidden rounded-lg border bg-muted", portrait ? "w-40" : "w-full max-w-xs")}
        style={{ aspectRatio: `${picture.width} / ${picture.height}` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- preview of a poster or a Cloudinary crop */}
        <img src={picture.src} alt="" className="absolute inset-0 size-full object-cover" crossOrigin="anonymous" />
        <svg viewBox={outline.viewBox} className="absolute inset-0 size-full" preserveAspectRatio="none" aria-hidden>
          <path
            d={outline.d}
            fill="none"
            stroke="white"
            strokeOpacity={0.85}
            strokeWidth={Math.max(picture.width, picture.height) / 400}
          />
        </svg>
      </div>
      <figcaption className="text-xs text-muted-foreground tabular-nums">
        {outline.cols * outline.rows === outline.pieces
          ? `${outline.cols} × ${outline.rows} = ${outline.pieces} pieces`
          : `${outline.pieces} pieces in a basket weave`}
      </figcaption>
    </figure>
  );
}
