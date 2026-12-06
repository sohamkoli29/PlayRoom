"use client";

import { useEffect } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSoundStore } from "@/lib/sounds";

/** Mutes or unmutes game sounds (and phone vibration). Remembered on this device. */
export function SoundToggle() {
  const muted = useSoundStore((s) => s.muted);
  const setMuted = useSoundStore((s) => s.setMuted);
  useEffect(() => {
    if (!useSoundStore.getState().hydrated) useSoundStore.getState().hydrate();
  }, []);
  const label = muted ? "Turn sounds on" : "Mute sounds";
  return (
    <Button
      variant="outline"
      size="icon"
      aria-label={label}
      aria-pressed={muted}
      title={label}
      onClick={() => setMuted(!muted)}
    >
      {muted ? <VolumeX /> : <Volume2 />}
    </Button>
  );
}
