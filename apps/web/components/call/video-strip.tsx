"use client";

import {
  VideoTrack,
  isTrackReference,
  useIsMuted,
  useIsSpeaking,
  useParticipantInfo,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import { MicOff } from "lucide-react";
import { parseCallMetadata } from "@playroom/shared";
import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";

const CAMERA_SOURCES = [{ source: Track.Source.Camera, withPlaceholder: true }] as const;

type Props = {
  /** grid: lobby; strip: beside (desktop) or above (mobile) the game board. */
  layout: "grid" | "strip";
};

/**
 * One tile per call participant. Off-screen or unmounted tiles stop downloading video
 * because the room uses adaptiveStream, which pauses tracks with no visible element.
 */
export function VideoStrip({ layout }: Props) {
  const tracks = useTracks([...CAMERA_SOURCES], { onlySubscribed: false });
  const sorted = [...tracks].sort(
    (a, b) => Number(b.participant.isLocal) - Number(a.participant.isLocal),
  );
  return (
    <ul
      className={cn(
        layout === "grid"
          ? "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"
          : "flex gap-2 overflow-x-auto lg:flex-col lg:overflow-x-visible lg:overflow-y-auto",
      )}
    >
      {sorted.map((trackRef) => (
        <li
          key={trackRef.participant.identity}
          className={cn(layout === "strip" && "w-36 shrink-0 sm:w-44 lg:w-full")}
        >
          <ParticipantTile trackRef={trackRef} />
        </li>
      ))}
    </ul>
  );
}

function ParticipantTile({ trackRef }: { trackRef: TrackReferenceOrPlaceholder }) {
  const { participant } = trackRef;
  const { name, metadata } = useParticipantInfo({ participant });
  const speaking = useIsSpeaking(participant);
  const cameraOff = useIsMuted(trackRef);
  const micMuted = useIsMuted({ participant, source: Track.Source.Microphone });
  const displayName = name || "Player";
  const { image } = parseCallMetadata(metadata);

  return (
    <div
      className={cn(
        "relative aspect-video overflow-hidden rounded-lg bg-muted ring-2 ring-transparent transition-shadow",
        speaking && !micMuted && "ring-emerald-500",
      )}
      data-speaking={speaking || undefined}
    >
      {isTrackReference(trackRef) && !cameraOff ? (
        <VideoTrack
          trackRef={trackRef}
          className={cn("size-full object-cover", participant.isLocal && "-scale-x-100")}
        />
      ) : (
        <div className="flex size-full items-center justify-center">
          <UserAvatar name={displayName} image={image} className="size-14" />
        </div>
      )}
      <div className="absolute inset-x-1 bottom-1 flex items-center gap-1">
        <span className="truncate rounded bg-black/60 px-1.5 py-0.5 text-xs text-white">
          {displayName}
          {participant.isLocal && " (you)"}
        </span>
        {micMuted && (
          <span className="rounded bg-red-600/90 p-0.5 text-white" aria-label="Microphone muted">
            <MicOff className="size-3.5" />
          </span>
        )}
      </div>
    </div>
  );
}
