"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, LoaderCircle, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useCallStore } from "@/store/call-store";
import { AudioPlaybackPrompt, DeniedBanner, ReconnectingBanner, UnavailableBanner } from "./call-banners";
import { CallControls } from "./call-controls";
import { useCall } from "./call-provider";
import { PreJoin } from "./pre-join";
import { VideoStrip } from "./video-strip";

/** Lobby view of the call: pre-join panel, then a responsive grid of tiles. */
export function LobbyCall() {
  const phase = useCallStore((s) => s.phase);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Video call</CardTitle>
        {phase === "idle" && (
          <CardDescription>Check your camera and mic, then join. The call stays on during the game.</CardDescription>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <DeniedBanner />
        {phase === "idle" ? <PreJoin /> : <CallBody layout="grid" />}
      </CardContent>
    </Card>
  );
}

/** Game view: a collapsible strip beside the board (desktop) or above it (mobile). */
export function GameCallStrip({ defaultOpen = true }: { defaultOpen?: boolean }) {
  const phase = useCallStore((s) => s.phase);
  const [open, setOpen] = useState(defaultOpen);
  const { join } = useCall();
  return (
    <aside className={cn("flex flex-col gap-3 lg:w-60 lg:shrink-0", !open && "lg:w-auto")}>
      <Button
        variant="ghost"
        size="sm"
        className="self-start"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <ChevronDown /> : <ChevronRight />} <Video /> Video
      </Button>
      {/* Collapsed tiles are unmounted, so adaptiveStream stops their video downloads. */}
      {open && (
        <div className="flex flex-col gap-3">
          <DeniedBanner />
          {phase === "idle" ? (
            <Button size="sm" onClick={() => void join()}>
              Join call
            </Button>
          ) : (
            <CallBody layout="strip" />
          )}
        </div>
      )}
    </aside>
  );
}

function CallBody({ layout }: { layout: "grid" | "strip" }) {
  const phase = useCallStore((s) => s.phase);
  const notice = useCallStore((s) => s.notice);
  const { join } = useCall();
  const compact = layout === "strip";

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
            <CallControls compact={compact} />
            <AudioPlaybackPrompt />
          </div>
        </div>
      );
  }
}
