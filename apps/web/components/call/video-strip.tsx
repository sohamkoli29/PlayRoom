"use client";

import { useEffect, useState } from "react";
import {
  VideoTrack,
  isTrackReference,
  useIsMuted,
  useIsSpeaking,
  useParticipantInfo,
  useSpeakingParticipants,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import { MicOff } from "lucide-react";
import { parseCallMetadata } from "@playroom/shared";
import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";

const CAMERA_SOURCES = [{ source: Track.Source.Camera, withPlaceholder: true }] as const;

/**
 * grid: every tile the same size; speaker: the active speaker large and the others
 * in a row below; row: small tiles side by side (the phone's mini view).
 */
export type TileLayout = "grid" | "speaker" | "row";

/**
 * One tile per call participant. Off-screen or unmounted tiles stop downloading video
 * because the room uses adaptiveStream, which pauses tracks with no visible element.
 * Grid columns follow the nearest `@container` (the dock panel), not the screen.
 */
export function VideoStrip({ layout }: { layout: TileLayout }) {
  const tracks = useTracks([...CAMERA_SOURCES], { onlySubscribed: false });
  const sorted = [...tracks].sort((a, b) => Number(b.participant.isLocal) - Number(a.participant.isLocal));
  const featuredId = useFeaturedSpeaker(sorted);

  if (layout === "speaker" && sorted.length > 1) {
    const featured = sorted.find((t) => t.participant.identity === featuredId) ?? sorted[0]!;
    const others = sorted.filter((t) => t !== featured);
    return (
      <div className="flex flex-col gap-2">
        <ParticipantTile trackRef={featured} />
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {others.map((trackRef) => (
            <li key={trackRef.participant.identity} className="w-28 shrink-0">
              <ParticipantTile trackRef={trackRef} small />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <ul
      className={cn(
        layout === "row" ? "flex gap-1.5 overflow-x-auto" : "grid grid-cols-1 gap-2 @xs:grid-cols-2 @2xl:grid-cols-3",
      )}
    >
      {sorted.map((trackRef) => (
        <li key={trackRef.participant.identity} className={cn(layout === "row" && "w-24 shrink-0")}>
          <ParticipantTile trackRef={trackRef} small={layout === "row"} />
        </li>
      ))}
    </ul>
  );
}

/** The latest other person to speak, kept while they're quiet so the big tile doesn't jump. */
function useFeaturedSpeaker(tracks: TrackReferenceOrPlaceholder[]): string | null {
  const speakers = useSpeakingParticipants();
  const loudest = speakers.find((p) => !p.isLocal)?.identity ?? null;
  const [featured, setFeatured] = useState<string | null>(null);
  useEffect(() => {
    // Remembers the last speaker between renders.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (loudest) setFeatured(loudest);
  }, [loudest]);
  if (featured && tracks.some((t) => t.participant.identity === featured)) return featured;
  return tracks.find((t) => !t.participant.isLocal)?.participant.identity ?? null;
}

export function ParticipantTile({
  trackRef,
  small = false,
}: {
  trackRef: TrackReferenceOrPlaceholder;
  small?: boolean;
}) {
  const { participant } = trackRef;
  const { name, metadata } = useParticipantInfo({ participant });
  const speaking = useIsSpeaking(participant);
  const cameraOff = useIsMuted(trackRef);
  const micMuted = useIsMuted({ participant, source: Track.Source.Microphone });
  const displayName = name || "Player";
  const { image } = parseCallMetadata(metadata);
  const states = [micMuted && "microphone muted", cameraOff && "camera off", speaking && !micMuted && "speaking"]
    .filter(Boolean)
    .join(", ");

  return (
    <div
      className={cn(
        "relative aspect-video overflow-hidden rounded-lg bg-muted ring-2 ring-transparent transition-shadow",
        speaking && !micMuted && "ring-emerald-500",
      )}
      data-speaking={speaking || undefined}
      role="group"
      aria-label={`${displayName}${participant.isLocal ? " (you)" : ""}${states ? `: ${states}` : ""}`}
    >
      {isTrackReference(trackRef) && !cameraOff ? (
        <VideoTrack
          trackRef={trackRef}
          className={cn("size-full object-cover", participant.isLocal && "-scale-x-100")}
        />
      ) : (
        <div className="flex size-full items-center justify-center">
          <UserAvatar name={displayName} image={image} className={small ? "size-8" : "size-14"} />
        </div>
      )}
      <div className={cn("absolute flex items-center gap-1", small ? "inset-x-0.5 bottom-0.5" : "inset-x-1 bottom-1")}>
        <span
          className={cn(
            "truncate rounded bg-black/60 text-white",
            small ? "px-1 text-[10px]" : "px-1.5 py-0.5 text-xs",
          )}
        >
          {displayName}
          {participant.isLocal && " (you)"}
        </span>
        {micMuted && (
          <span className="rounded bg-red-600/90 p-0.5 text-white" aria-hidden>
            <MicOff className={small ? "size-2.5" : "size-3.5"} />
          </span>
        )}
      </div>
    </div>
  );
}
