"use client";

import { useEffect, useState } from "react";
import { Room } from "livekit-client";

/**
 * Lists cameras, mics or speakers. Labels stay empty until the browser grants access,
 * so pass a `refreshKey` that changes once a preview track starts.
 */
export function useDevices(kind: MediaDeviceKind, refreshKey?: unknown): MediaDeviceInfo[] {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () => {
      Room.getLocalDevices(kind, false)
        .then((list) => alive && setDevices(list.filter((d) => d.deviceId !== "")))
        .catch(() => alive && setDevices([]));
    };
    load();
    navigator.mediaDevices?.addEventListener("devicechange", load);
    return () => {
      alive = false;
      navigator.mediaDevices?.removeEventListener("devicechange", load);
    };
  }, [kind, refreshKey]);
  return devices;
}

const FALLBACK_LABEL: Record<MediaDeviceKind, string> = {
  audioinput: "Microphone",
  videoinput: "Camera",
  audiooutput: "Speaker",
};

export function deviceLabel(device: MediaDeviceInfo, index: number): string {
  return device.label || `${FALLBACK_LABEL[device.kind]} ${index + 1}`;
}
