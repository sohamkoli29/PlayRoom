"use client";

import { LoaderCircle, Mic, MicOff, Video, VideoOff } from "lucide-react";
import { useLocalParticipant } from "@livekit/components-react";
import { Button } from "@/components/ui/button";
import { useCallStore } from "@/store/call-store";
import { AudioPlaybackPrompt, DeniedBanner, ReconnectingBanner, UnavailableBanner } from "./call-banners";
import { CallControls } from "./call-controls";
import { useCall } from "./call-provider";
import { PreJoin } from "./pre-join";
import { VideoStrip, type TileLayout } from "./video-strip";

/**
 * The Audio & Cam panel's body: the pre-join check before joining, then the
 * tiles and controls, or the right message while joining, paused or left.
 */
export function CallPanelBody({ layout }: { layout: Exclude<TileLayout, "row"> }) {
  const phase = useCallStore((s) => s.phase);
  return (
    <div className="flex flex-col gap-3">
      <DeniedBanner />
      {phase === "idle" ? <PreJoin /> : <CallBody layout={layout} />}
    </div>
  );
}

function CallBody({ layout }: { layout: Exclude<TileLayout, "row"> }) {
  const phase = useCallStore((s) => s.phase);
  const notice = useCallStore((s) => s.notice);
  const { join } = useCall();

  switch (phase) {
    case "connecting":
      return (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" /> Joining the call…
        </p>
      );
    case "paused":
      return <ReconnectingBanner />;
    case "unavailable":
      return <UnavailableBanner />;
    case "left":
      return (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <p className="text-muted-foreground">{notice ?? "You left the call. You're still in the room."}</p>
          <Button size="sm" onClick={() => void join()}>
            Rejoin call
          </Button>
        </div>
      );
    default:
      // connected or reconnecting (LiveKit keeps the participants while it retries)
      return (
        <div className="flex flex-col gap-3">
          {phase === "reconnecting" && <ReconnectingBanner />}
          <VideoStrip layout={layout} />
          <div className="flex flex-wrap items-center gap-2">
            <CallControls compact />
            <AudioPlaybackPrompt />
          </div>
        </div>
      );
  }
}

/** The phone's pinned mini view: a row of small tiles with mic and camera buttons. */
export function CallMini() {
  const phase = useCallStore((s) => s.phase);
  const { join } = useCall();
  if (phase === "connected" || phase === "reconnecting") return <ConnectedMini />;
  const busy = phase === "connecting";
  return (
    <div className="flex items-center gap-2 text-sm">
      <p className="min-w-0 flex-1 truncate text-muted-foreground">
        {busy ? "Joining the call…" : phase === "unavailable" ? "Video is unavailable" : "Not in the call"}
      </p>
      {!busy && (
        <Button size="sm" onClick={() => void join()}>
          {phase === "idle" ? "Join call" : "Rejoin"}
        </Button>
      )}
    </div>
  );
}

function ConnectedMini() {
  const { toggleMic, toggleCamera } = useCall();
  const { isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <VideoStrip layout="row" />
      </div>
      <div className="flex flex-col gap-1">
        <Button
          size="icon-sm"
          variant={isMicrophoneEnabled ? "secondary" : "destructive"}
          aria-label={isMicrophoneEnabled ? "Mute mic (M)" : "Unmute mic (M)"}
          aria-pressed={!isMicrophoneEnabled}
          onClick={() => void toggleMic()}
        >
          {isMicrophoneEnabled ? <Mic /> : <MicOff />}
        </Button>
        <Button
          size="icon-sm"
          variant={isCameraEnabled ? "secondary" : "destructive"}
          aria-label={isCameraEnabled ? "Turn camera off (V)" : "Turn camera on (V)"}
          aria-pressed={!isCameraEnabled}
          onClick={() => void toggleCamera()}
        >
          {isCameraEnabled ? <Video /> : <VideoOff />}
        </Button>
      </div>
    </div>
  );
}
