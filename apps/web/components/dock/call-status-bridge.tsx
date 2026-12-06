"use client";

import { useEffect } from "react";
import { useLocalParticipant, useMaybeRoomContext, useSpeakingParticipants } from "@livekit/components-react";
import { useCallStore } from "@/store/call-store";
import { useDockStore } from "@/store/dock-store";

/**
 * Feeds the dock's status dots: is my mic muted, is anyone speaking. LiveKit's
 * hooks need a room, so the live part only mounts once CallProvider made one.
 */
export function CallStatusBridge() {
  const room = useMaybeRoomContext();
  const phase = useCallStore((s) => s.phase);
  const micPref = useCallStore((s) => s.prefs.micOn);
  const inCall = room !== undefined && (phase === "connected" || phase === "reconnecting");

  useEffect(() => {
    // Before joining (or after leaving) the dot shows the saved mic choice.
    if (!inCall) useDockStore.getState().setCallStatus({ micMuted: !micPref, speaking: false });
  }, [inCall, micPref]);

  return inCall ? <LiveStatus /> : null;
}

function LiveStatus() {
  const { isMicrophoneEnabled } = useLocalParticipant();
  const speaking = useSpeakingParticipants().length > 0;
  useEffect(() => {
    useDockStore.getState().setCallStatus({ micMuted: !isMicrophoneEnabled, speaking });
  }, [isMicrophoneEnabled, speaking]);
  return null;
}
