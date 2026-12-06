import { create } from "zustand";
import type { Corner, PanelId, Rect } from "@/lib/dock-geometry";
import { defaultDockPrefs, saveDockPrefs, type DockPrefs } from "@/lib/dock-prefs";

export type RoomPhase = "lobby" | "playing" | "results";

/** First-time pin state per phase; a player's own choice (prefs.pinned) wins over these. */
export const PHASE_PIN_DEFAULTS: Record<RoomPhase, Record<PanelId, boolean>> = {
  lobby: { call: true, chat: true },
  playing: { call: false, chat: false },
  results: { call: true, chat: false },
};

export type ChatPreview = { id: string; name: string; text: string };

type DockStore = {
  prefs: DockPrefs;
  phase: RoomPhase;
  /** Sub-bubbles showing. */
  expanded: boolean;
  /** The one unpinned panel that's open (a popover, or a bottom sheet on phones). */
  open: PanelId | null;
  unread: number;
  preview: ChatPreview | null;
  /** Live call state, written by the call bridge while a LiveKit room exists. */
  micMuted: boolean;
  speaking: boolean;

  hydrate: (prefs: DockPrefs) => void;
  setPhase: (phase: RoomPhase) => void;
  setExpanded: (expanded: boolean) => void;
  setCorner: (corner: Corner) => void;
  /**
   * Opens a panel: an unpinned one becomes the popover (closing the other). On
   * phones `force` also opens a pinned one, as a full sheet over its mini view.
   */
  openPanel: (panel: PanelId, force?: boolean) => void;
  closePanel: () => void;
  setPinned: (panel: PanelId, pinned: boolean) => void;
  setRect: (panel: PanelId, rect: Rect) => void;
  setUnread: (unread: number) => void;
  setPreview: (preview: ChatPreview | null) => void;
  setCallStatus: (status: { micMuted: boolean; speaking: boolean }) => void;
};

export function isPinned(prefs: DockPrefs, phase: RoomPhase, panel: PanelId): boolean {
  return prefs.pinned[panel] ?? PHASE_PIN_DEFAULTS[phase][panel];
}

export const useDockStore = create<DockStore>()((set, get) => {
  const savePrefs = (patch: Partial<DockPrefs>) => {
    const prefs = { ...get().prefs, ...patch };
    saveDockPrefs(prefs);
    set({ prefs });
  };

  return {
    prefs: defaultDockPrefs(),
    phase: "lobby",
    expanded: false,
    open: null,
    unread: 0,
    preview: null,
    micMuted: false,
    speaking: false,

    hydrate: (prefs) => set({ prefs }),
    setPhase: (phase) => {
      if (phase === get().phase) return;
      // A new phase starts tidy: the game gets the whole board.
      set({ phase, expanded: false, open: null });
    },
    setExpanded: (expanded) => set({ expanded }),
    setCorner: (corner) => savePrefs({ corner }),
    openPanel: (panel, force = false) => {
      const { prefs, phase } = get();
      set({ open: force || !isPinned(prefs, phase, panel) ? panel : null });
    },
    closePanel: () => set({ open: null }),
    setPinned: (panel, pinned) => {
      savePrefs({ pinned: { ...get().prefs.pinned, [panel]: pinned } });
      // Unpinning leaves the panel open as the popover; pinning frees the popover slot.
      set({ open: pinned ? (get().open === panel ? null : get().open) : panel });
    },
    setRect: (panel, rect) => savePrefs({ rects: { ...get().prefs.rects, [panel]: rect } }),
    setUnread: (unread) => set({ unread }),
    setPreview: (preview) => set({ preview }),
    setCallStatus: ({ micMuted, speaking }) => {
      const s = get();
      if (s.micMuted !== micMuted || s.speaking !== speaking) set({ micMuted, speaking });
    },
  };
});
