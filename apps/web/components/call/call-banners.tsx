"use client";

import { useAudioPlayback } from "@livekit/components-react";
import { CameraOff, LoaderCircle, Volume2, VideoOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCallStore } from "@/store/call-store";
import { UNAVAILABLE_MESSAGE, useCall } from "./call-provider";

/** Camera or mic blocked by the browser: the player is in the call without it. */
export function DeniedBanner() {
  const denied = useCallStore((s) => s.denied);
  const dismiss = useCallStore((s) => s.dismissDenied);
  if (!denied.camera && !denied.microphone) return null;
  const what =
    denied.camera && denied.microphone ? "camera and microphone" : denied.camera ? "camera" : "microphone";
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
      <CameraOff className="mt-0.5 size-4 shrink-0" />
      <div className="flex-1">
        <p className="font-medium">Your browser blocked the {what}</p>
        <p className="text-muted-foreground">
          You can still talk, watch and play without it. To allow it, click the camera or lock icon in the
          address bar, set {what} to Allow, then turn it on again here.
        </p>
      </div>
      <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={dismiss}>
        <X />
      </Button>
    </div>
  );
}

/** Token, connection or quota failure. Retry joins again; the game keeps going regardless. */
export function UnavailableBanner() {
  const { join } = useCall();
  const notice = useCallStore((s) => s.notice);
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
      <VideoOff className="size-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{UNAVAILABLE_MESSAGE}</p>
        {notice && <p className="text-muted-foreground">{notice}</p>}
      </div>
      <Button size="sm" variant="outline" onClick={() => void join()}>
        Retry
      </Button>
    </div>
  );
}

export function ReconnectingBanner() {
  return (
    <div role="status" className="flex items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
      <LoaderCircle className="size-4 shrink-0 animate-spin" />
      <p className="font-medium">Reconnecting video…</p>
    </div>
  );
}

/** Browsers block sound until the page gets a click; this asks for one when needed. */
export function AudioPlaybackPrompt() {
  const { canPlayAudio, startAudio } = useAudioPlayback();
  if (canPlayAudio) return null;
  return (
    <Button size="sm" onClick={() => void startAudio()}>
      <Volume2 /> Click to hear the others
    </Button>
  );
}
