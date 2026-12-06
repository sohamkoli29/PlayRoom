"use client";

import { create } from "zustand";

/**
 * Short game sounds from public/sounds (a few KB each). Nothing is downloaded
 * until a sound first plays; after that the decoded clip is reused. Browsers only
 * allow audio after the page gets a click or key press, so early sounds are
 * silently skipped.
 */
export const SOUNDS = {
  snap: "/sounds/snap.wav",
  placed: "/sounds/placed.wav",
  join: "/sounds/join.wav",
  streak: "/sounds/streak.wav",
  complete: "/sounds/complete.wav",
  chat: "/sounds/chat.wav",
  playerJoined: "/sounds/player-joined.wav",
  playerLeft: "/sounds/player-left.wav",
} as const;

export type SoundName = keyof typeof SOUNDS;

const MUTED_KEY = "playroom:sounds-muted";

type SoundStore = { muted: boolean; hydrated: boolean; setMuted: (muted: boolean) => void; hydrate: () => void };

export const useSoundStore = create<SoundStore>()((set) => ({
  muted: false,
  hydrated: false,
  setMuted: (muted) => {
    try {
      window.localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
    } catch {
      // Blocked storage: the choice lasts until the tab closes.
    }
    set({ muted });
  },
  hydrate: () => {
    let muted = false;
    try {
      muted = window.localStorage.getItem(MUTED_KEY) === "1";
    } catch {
      // Blocked storage: sounds on.
    }
    set({ muted, hydrated: true });
  },
}));

let context: AudioContext | null = null;
const buffers = new Map<SoundName, Promise<AudioBuffer | null>>();

function audioContext(): AudioContext | null {
  if (context) return context;
  const Ctor =
    window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  context = new Ctor();
  return context;
}

function load(ctx: AudioContext, name: SoundName): Promise<AudioBuffer | null> {
  let pending = buffers.get(name);
  if (!pending) {
    pending = fetch(SOUNDS[name])
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
      .then((data) => ctx.decodeAudioData(data))
      .catch(() => {
        buffers.delete(name); // try again next time
        return null;
      });
    buffers.set(name, pending);
  }
  return pending;
}

/** Plays a sound unless sounds are muted. `volume` is 0–1. */
export function playSound(name: SoundName, volume = 1): void {
  if (typeof window === "undefined" || useSoundStore.getState().muted) return;
  const ctx = audioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  void load(ctx, name).then((buffer) => {
    if (!buffer || ctx.state !== "running") return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(gain).connect(ctx.destination);
    source.start();
  });
}

/** A short buzz on phones (a correct placement). Follows the sounds toggle. */
export function vibrate(ms = 30): void {
  if (typeof navigator === "undefined" || useSoundStore.getState().muted) return;
  navigator.vibrate?.(ms);
}
