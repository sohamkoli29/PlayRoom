"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { RoomAudioRenderer, RoomContext } from "@livekit/components-react";
import {
  DisconnectReason,
  MediaDeviceFailure,
  Room,
  RoomEvent,
  VideoPreset,
  VideoPresets,
  type RoomOptions,
} from "livekit-client";
import { toast } from "sonner";
import type { LiveKitTokenResponse } from "@playroom/shared";
import { canPickSpeaker, loadCallPrefs } from "@/lib/call-prefs";
import { postJson } from "@/lib/post-json";
import { useCallStore, type CallDevice } from "@/store/call-store";
import { useRoomStore } from "@/store/room-store";

const LIVEKIT_URL = process.env.NEXT_PUBLIC_LIVEKIT_URL;
const HIDDEN_DISCONNECT_MS = 5 * 60 * 1000;
export const UNAVAILABLE_MESSAGE = "Video is unavailable right now — the game still works.";

/** 360p / 15 fps camera with simulcast; adaptive stream pauses video for hidden tiles. */
const ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  videoCaptureDefaults: { resolution: { ...VideoPresets.h360.resolution, frameRate: 15 } },
  publishDefaults: {
    simulcast: true,
    videoEncoding: { maxBitrate: 450_000, maxFramerate: 15 },
    videoSimulcastLayers: [new VideoPreset(320, 180, 120_000, 15)],
  },
  audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
};

const DEVICE_LABEL: Record<CallDevice, string> = { camera: "camera", microphone: "microphone" };

export type CallActions = {
  room: Room | null;
  join: () => Promise<void>;
  leave: () => void;
  toggleMic: () => Promise<void>;
  toggleCamera: () => Promise<void>;
  selectDevice: (kind: MediaDeviceKind, deviceId: string) => Promise<void>;
};

const CallContext = createContext<CallActions | null>(null);

export function useCall(): CallActions {
  const value = useContext(CallContext);
  if (!value) throw new Error("useCall must be used inside <CallProvider>");
  return value;
}

/** True when a key press is meant for a text field, not a shortcut. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.role === "textbox";
}

/** Shows the right banner or toast when the browser refuses a camera or mic. */
export function reportDeviceError(device: CallDevice, error: unknown) {
  const failure = MediaDeviceFailure.getFailure(error);
  if (failure === MediaDeviceFailure.PermissionDenied) {
    useCallStore.getState().setDenied(device, true);
    return;
  }
  const label = DEVICE_LABEL[device];
  toast.error(
    failure === MediaDeviceFailure.NotFound
      ? `No ${label} found`
      : failure === MediaDeviceFailure.DeviceInUse
        ? `Your ${label} is being used by another app`
        : `Couldn't start your ${label}`,
  );
}

/**
 * One LiveKit room per PlayRoom room, mounted at the /room/[code] level so the call
 * stays connected while the room switches between lobby, playing and results.
 */
export function CallProvider({ code, children }: { code: string; children: React.ReactNode }) {
  const [room, setRoom] = useState<Room | null>(null);
  const joiningRef = useRef(false);

  useEffect(() => {
    const store = useCallStore.getState();
    store.setPhase("idle");
    store.dismissDenied();
    store.hydratePrefs(loadCallPrefs());
    const created = new Room(ROOM_OPTIONS);
    // Creating the room here, not during render, keeps LiveKit out of the server render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRoom(created);
    return () => {
      void created.disconnect();
    };
  }, []);

  const enableSavedDevices = useCallback(async (target: Room) => {
    const { prefs } = useCallStore.getState();
    // Not exact: a saved device that was unplugged falls back to the default one.
    if (prefs.audioInput) await target.switchActiveDevice("audioinput", prefs.audioInput, false).catch(() => {});
    if (prefs.videoInput) await target.switchActiveDevice("videoinput", prefs.videoInput, false).catch(() => {});
    if (prefs.audioOutput && canPickSpeaker()) {
      await target.switchActiveDevice("audiooutput", prefs.audioOutput).catch(() => {});
    }
    // One at a time, so the browser's permission prompts don't race.
    if (prefs.micOn) {
      await target.localParticipant
        .setMicrophoneEnabled(true)
        .catch((error: unknown) => reportDeviceError("microphone", error));
    }
    if (prefs.camOn) {
      await target.localParticipant
        .setCameraEnabled(true)
        .catch((error: unknown) => reportDeviceError("camera", error));
    }
  }, []);

  const join = useCallback(
    async (resume = false) => {
      if (!room || joiningRef.current) return;
      joiningRef.current = true;
      const store = useCallStore.getState();
      store.setPhase(resume ? "reconnecting" : "connecting");
      try {
        if (!LIVEKIT_URL) {
          store.setPhase("unavailable", "Video isn't set up on this server.");
          return;
        }
        const result = await postJson<LiveKitTokenResponse>("/api/livekit-token", { code });
        if (!result.ok) {
          store.setPhase("unavailable", result.error);
          return;
        }
        try {
          await room.connect(LIVEKIT_URL, result.data.token);
        } catch {
          // Network trouble, or the free plan's monthly allowance is used up.
          store.setPhase("unavailable");
          return;
        }
        await room.startAudio().catch(() => {});
        await enableSavedDevices(room);
        // The player may have left (or the tab hid) while devices were starting.
        if (room.state === "connected") store.setPhase("connected");
      } finally {
        joiningRef.current = false;
      }
    },
    [room, code, enableSavedDevices],
  );

  const leave = useCallback(() => {
    useCallStore.getState().setPhase("left");
    void room?.disconnect();
  }, [room]);

  // LiveKit's own reconnects and unexpected drops.
  useEffect(() => {
    if (!room) return;
    const store = useCallStore.getState();
    const onReconnecting = () => store.setPhase("reconnecting");
    const onReconnected = () => store.setPhase("connected");
    const onDisconnected = (reason?: DisconnectReason) => {
      // Every disconnect we start ourselves is CLIENT_INITIATED and sets its own phase.
      if (reason === DisconnectReason.CLIENT_INITIATED) return;
      if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
        store.setPhase("left", "You joined the call from another tab or window.");
      } else {
        store.setPhase("unavailable", "Lost the connection to the video call.");
      }
    };
    room
      .on(RoomEvent.Reconnecting, onReconnecting)
      .on(RoomEvent.Reconnected, onReconnected)
      .on(RoomEvent.Disconnected, onDisconnected);
    return () => {
      room
        .off(RoomEvent.Reconnecting, onReconnecting)
        .off(RoomEvent.Reconnected, onReconnected)
        .off(RoomEvent.Disconnected, onDisconnected);
    };
  }, [room]);

  // Hidden for over 5 minutes: free the LiveKit seat, rejoin when the tab is visible again.
  useEffect(() => {
    if (!room) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onVisibility = () => {
      const { phase, setPhase } = useCallStore.getState();
      if (document.visibilityState === "hidden") {
        if (phase !== "connected" && phase !== "reconnecting") return;
        timer = setTimeout(() => {
          setPhase("paused");
          void room.disconnect();
        }, HIDDEN_DISCONNECT_MS);
      } else {
        clearTimeout(timer);
        if (phase === "paused") void join(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [room, join]);

  // Leaving the room (here or in another tab) also ends the call.
  const roomConnection = useRoomStore((s) => s.connection);
  useEffect(() => {
    if (roomConnection === "left") leave();
  }, [roomConnection, leave]);

  const actions = useMemo<CallActions>(() => {
    async function toggle(device: CallDevice) {
      const { phase, prefs, setPrefs, setDenied } = useCallStore.getState();
      const key = device === "camera" ? "camOn" : "micOn";
      if (!room || phase !== "connected") {
        setPrefs({ [key]: !prefs[key] });
        return;
      }
      const lp = room.localParticipant;
      const next = device === "camera" ? !lp.isCameraEnabled : !lp.isMicrophoneEnabled;
      try {
        if (device === "camera") await lp.setCameraEnabled(next);
        else await lp.setMicrophoneEnabled(next);
        setPrefs({ [key]: next });
        if (next) setDenied(device, false);
      } catch (error) {
        reportDeviceError(device, error);
      }
    }

    return {
      room,
      join: () => join(false),
      leave,
      toggleMic: () => toggle("microphone"),
      toggleCamera: () => toggle("camera"),
      selectDevice: async (kind, deviceId) => {
        const { setPrefs } = useCallStore.getState();
        const key = kind === "audioinput" ? "audioInput" : kind === "videoinput" ? "videoInput" : "audioOutput";
        setPrefs({ [key]: deviceId });
        if (!room) return;
        try {
          await room.switchActiveDevice(kind, deviceId);
        } catch {
          toast.error("Couldn't switch to that device");
        }
      },
    };
  }, [room, join, leave]);

  // M toggles the mic and V the camera anywhere in the room, except while typing.
  const { toggleMic, toggleCamera } = actions;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === "m") void toggleMic();
      else if (key === "v") void toggleCamera();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleMic, toggleCamera]);

  return (
    <CallContext.Provider value={actions}>
      <RoomContext.Provider value={room ?? undefined}>
        {children}
        {/* Here, not in the strip, so collapsing the video strip never mutes anyone. */}
        {room && <RoomAudioRenderer room={room} />}
      </RoomContext.Provider>
    </CallContext.Provider>
  );
}
