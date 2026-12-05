import { create } from "zustand";
import { defaultCallPrefs, saveCallPrefs, type CallPrefs } from "@/lib/call-prefs";

/**
 * idle:         not in the call yet (pre-join panel)
 * connecting:   fetching a token and connecting to LiveKit
 * connected:    in the call
 * reconnecting: LiveKit is retrying, or the tab came back after a long hide
 * paused:       tab hidden for over 5 minutes, so we disconnected; resumes when visible
 * left:         the player pressed "Leave call" (still in the room)
 * unavailable:  token, connection or quota failure; the game keeps working
 */
export type CallPhase =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "paused"
  | "left"
  | "unavailable";

export type CallDevice = "camera" | "microphone";

type CallStore = {
  phase: CallPhase;
  /** Extra line under "left" or "unavailable". */
  notice: string | null;
  prefs: CallPrefs;
  /** Devices the browser refused, shown in a dismissible banner. */
  denied: Record<CallDevice, boolean>;
  setPhase: (phase: CallPhase, notice?: string | null) => void;
  setPrefs: (patch: Partial<CallPrefs>) => void;
  /** Loads saved prefs on mount (localStorage isn't available during SSR). */
  hydratePrefs: (prefs: CallPrefs) => void;
  setDenied: (device: CallDevice, denied: boolean) => void;
  dismissDenied: () => void;
};

export const useCallStore = create<CallStore>()((set, get) => ({
  phase: "idle",
  notice: null,
  prefs: { ...defaultCallPrefs(), camOn: false },
  denied: { camera: false, microphone: false },
  setPhase: (phase, notice = null) => set({ phase, notice }),
  setPrefs: (patch) => {
    const prefs = { ...get().prefs, ...patch };
    saveCallPrefs(prefs);
    set({ prefs });
  },
  hydratePrefs: (prefs) => set({ prefs }),
  setDenied: (device, denied) => set((s) => ({ denied: { ...s.denied, [device]: denied } })),
  dismissDenied: () => set({ denied: { camera: false, microphone: false } }),
}));
