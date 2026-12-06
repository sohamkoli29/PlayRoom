"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { LayoutGrid, UserSquare2 } from "lucide-react";
import type { AckResponse, ReactionEmoji } from "@playroom/shared";
import { Button } from "@/components/ui/button";
import { CallMini, CallPanelBody } from "@/components/call/call-panel";
import { ChatPanel } from "@/components/room/chat-panel";
import { ReactionBar } from "@/components/room/reactions";
import {
  BUBBLE_SIZE,
  EDGE,
  PANEL_IDS,
  avoidShift,
  clampRect,
  cornerPosition,
  defaultPinnedRects,
  dockFootprint,
  popoverRect,
  type PanelId,
} from "@/lib/dock-geometry";
import { loadDockPrefs } from "@/lib/dock-prefs";
import { isPinned, useDockStore, type RoomPhase } from "@/store/dock-store";
import { CallStatusBridge } from "./call-status-bridge";
import { DockBubble, bubbleRect } from "./dock-bubble";
import { BottomSheet, FloatingWindow, MiniPanel, PanelHeader, PopoverPanel } from "./dock-panels";
import { MOBILE_QUERY, useAvoidRects, useMediaQuery, useViewport } from "./use-layout";
import { useChatNotifications } from "./use-chat-notifications";

const CHAT_INPUT_ID = "dock-chat-input";
const POPOVER_SIZE: Record<PanelId, { width: number; height: number }> = {
  call: { width: 400, height: 480 },
  chat: { width: 360, height: 460 },
};

type Props = {
  youId: string;
  phase: RoomPhase;
  /** False until the game server connection is up (chat input disabled). */
  connected: boolean;
  onSend: (text: string) => Promise<AckResponse>;
  onReact: (emoji: ReactionEmoji) => Promise<AckResponse>;
};

/**
 * The room's floating communication dock: one "+" bubble with Audio & Cam and
 * Chat panels that can be pinned open or used as popovers, so the board keeps
 * the whole screen. Reuses the call (CallProvider) and chat (room store) as is.
 */
export function CommunicationDock({ youId, phase, connected, onSend, onReact }: Props) {
  const viewport = useViewport();
  const mobile = useMediaQuery(MOBILE_QUERY);
  const avoid = useAvoidRects();
  const prefs = useDockStore((s) => s.prefs);
  const open = useDockStore((s) => s.open);
  const expanded = useDockStore((s) => s.expanded);
  const [layout, setLayout] = useState<"grid" | "speaker">("grid");
  const clusterRef = useRef<HTMLDivElement>(null);
  const [miniEl, setMiniEl] = useState<HTMLDivElement | null>(null);
  useBottomSpace(miniEl);
  const popoverRef = useRef<HTMLElement>(null);

  useEffect(() => {
    useDockStore.getState().hydrate(loadDockPrefs());
  }, []);
  useEffect(() => {
    useDockStore.getState().setPhase(phase);
  }, [phase]);

  const pinned = (panel: PanelId) => isPinned(prefs, phase, panel);
  const chatVisible = open === "chat" || pinned("chat");
  useChatNotifications(youId, chatVisible);

  // Phones keep the bubble bottom-right, above the home bar.
  const corner = mobile ? "bottom-right" : prefs.corner;

  useDockShortcuts({ mobile, chatPinned: pinned("chat"), phase });
  useOutsideClose(open !== null, popoverRef, clusterRef);

  if (!viewport) return <CallStatusBridge />;

  const base = cornerPosition(corner, viewport, { width: BUBBLE_SIZE, height: BUBBLE_SIZE });
  const shift = avoidShift(dockFootprint(corner, viewport, expanded), avoid, corner, viewport);
  const at = { x: base.x, y: base.y + shift };
  const defaults = defaultPinnedRects(corner, viewport);
  const dock = useDockStore.getState();

  const toggle = (panel: PanelId) => {
    if (open === panel) dock.closePanel();
    else if (pinned(panel) && !mobile) focusPanel(panel);
    else dock.openPanel(panel, mobile);
  };
  const close = (panel: PanelId) => {
    if (open === panel) dock.closePanel();
    // Closing a pinned window (or a phone's mini view) unpins it.
    else if (pinned(panel)) {
      dock.setPinned(panel, false);
      dock.closePanel();
    }
  };
  const pin = (panel: PanelId, next: boolean) => {
    if (next && !prefs.rects[panel] && open === panel && popoverRef.current && !mobile) {
      // A popover pinned in place keeps its spot as the window's first position.
      const r = popoverRef.current.getBoundingClientRect();
      dock.setRect(panel, { x: r.x, y: r.y, width: r.width, height: r.height });
    }
    dock.setPinned(panel, next);
  };

  const headerFor = (panel: PanelId, extra?: { mini?: boolean }) => (
    <PanelHeader
      panel={panel}
      pinned={pinned(panel)}
      onPin={(next) => pin(panel, next)}
      onClose={() => close(panel)}
      onExpand={extra?.mini ? () => dock.openPanel(panel, true) : undefined}
      extra={
        panel === "call" && !extra?.mini ? (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={layout === "grid" ? "Speaker layout" : "Grid layout"}
            title={layout === "grid" ? "Speaker layout" : "Grid layout"}
            onClick={() => setLayout(layout === "grid" ? "speaker" : "grid")}
          >
            {layout === "grid" ? <UserSquare2 /> : <LayoutGrid />}
          </Button>
        ) : undefined
      }
    />
  );

  const body = (panel: PanelId) =>
    panel === "call" ? (
      <CallPanelBody layout={layout} />
    ) : (
      <div className="flex h-full min-h-64 flex-col gap-2">
        <div className="min-h-0 flex-1">
          <ChatPanel
            youId={youId}
            disabled={!connected}
            onSend={onSend}
            inputId={open === "chat" || !mobile ? CHAT_INPUT_ID : undefined}
          />
        </div>
        <ReactionBar disabled={!connected} onReact={onReact} compact />
      </div>
    );

  const miniBody = (panel: PanelId) =>
    panel === "call" ? <CallMini /> : <ChatPanel youId={youId} disabled={!connected} onSend={onSend} limit={2} />;

  const pinnedPanels = PANEL_IDS.filter((p) => pinned(p));
  const bottomInset = (viewport.safeBottom ?? 0) + EDGE;

  return (
    <div className="pointer-events-none fixed inset-0 z-40" data-dock>
      <CallStatusBridge />

      {/* Desktop: pinned panels are floating windows. */}
      {!mobile &&
        pinnedPanels.map((panel) => (
          <FloatingWindow
            key={panel}
            panel={panel}
            viewport={viewport}
            rect={clampRect(prefs.rects[panel] ?? defaults[panel], viewport)}
            onRect={(rect) => dock.setRect(panel, rect)}
            header={headerFor(panel)}
          >
            {body(panel)}
          </FloatingWindow>
        ))}

      {/* Phones: pinned panels shrink to mini views stacked above the bottom edge, left of the bubble. */}
      {mobile && pinnedPanels.length > 0 && (
        <div
          ref={setMiniEl}
          className="absolute left-2 flex flex-col gap-2"
          style={{ bottom: bottomInset, right: BUBBLE_SIZE + EDGE + 8 }}
        >
          {pinnedPanels.map((panel) => (
            <MiniPanel key={panel} panel={panel} header={headerFor(panel, { mini: true })}>
              {miniBody(panel)}
            </MiniPanel>
          ))}
        </div>
      )}

      <DockBubble
        at={at}
        corner={corner}
        viewport={viewport}
        draggable={!mobile}
        shown={{ call: open === "call" || pinned("call"), chat: chatVisible }}
        onToggle={toggle}
        onOpenChat={() => {
          if (pinned("chat") && !mobile) focusPanel("chat");
          else dock.openPanel("chat", mobile);
        }}
        onDrop={(next) => dock.setCorner(next)}
        clusterRef={clusterRef}
      />

      <AnimatePresence>
        {open &&
          (mobile ? (
            <BottomSheet
              key={`sheet-${open}`}
              panel={open}
              rect={{ x: 0, y: 0, width: 0, height: 0 }}
              panelRef={popoverRef}
              bottomInset={viewport.safeBottom ?? 0}
              onClose={() => dock.closePanel()}
              header={headerFor(open)}
            >
              {body(open)}
            </BottomSheet>
          ) : (
            <PopoverPanel
              key={`popover-${open}`}
              panel={open}
              rect={popoverRect(corner, bubbleRect(at), viewport, POPOVER_SIZE[open])}
              panelRef={popoverRef}
              header={headerFor(open)}
            >
              {body(open)}
            </PopoverPanel>
          ))}
      </AnimatePresence>
    </div>
  );
}

/**
 * Phones: publishes the mini views' height as --dock-bottom-space on <html>, so
 * the page can pad its bottom and nothing ends up stuck under them.
 */
function useBottomSpace(el: HTMLDivElement | null) {
  useEffect(() => {
    const root = document.documentElement;
    if (!el) {
      root.style.setProperty("--dock-bottom-space", "0px");
      return;
    }
    const observer = new ResizeObserver(() =>
      root.style.setProperty("--dock-bottom-space", `${el.offsetHeight + 16}px`),
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--dock-bottom-space");
    };
  }, [el]);
}

/** Brings a pinned window's focus target forward (the chat input, or the window). */
function focusPanel(panel: PanelId) {
  const target =
    panel === "chat"
      ? document.getElementById(CHAT_INPUT_ID)
      : document.querySelector<HTMLElement>(`#dock-panel-${panel} button`);
  target?.focus();
}

/** True when a key press is meant for a text field, not a shortcut. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.role === "textbox";
}

/** C toggles the chat, Esc closes the unpinned panel (or collapses the bubble). M and V live in CallProvider. */
function useDockShortcuts({ mobile, chatPinned, phase }: { mobile: boolean; chatPinned: boolean; phase: RoomPhase }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const dock = useDockStore.getState();
      const inDockPanel = event.target instanceof HTMLElement && event.target.closest("[data-dock-panel]") !== null;
      if (event.key === "Escape") {
        // Esc from a field in the open panel still closes it (a dialog must be escapable).
        if (isTyping(event.target) && !inDockPanel) return;
        if (dock.open) dock.closePanel();
        else if (dock.expanded) dock.setExpanded(false);
        return;
      }
      if (isTyping(event.target)) return;
      if (event.key.toLowerCase() === "c") {
        event.preventDefault();
        if (dock.open === "chat") dock.closePanel();
        else if (chatPinned && !mobile) focusPanel("chat");
        else dock.openPanel("chat", mobile);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobile, chatPinned, phase]);
}

/**
 * Closes the unpinned panel when the player presses anywhere outside it and the
 * bubbles. The press still reaches the board: nothing is blocked or swallowed.
 * Menus and lists the panel opened in a portal (device picker) count as inside.
 */
function useOutsideClose(
  active: boolean,
  panelRef: React.RefObject<HTMLElement | null>,
  clusterRef: React.RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    if (!active) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (panelRef.current?.contains(target) || clusterRef.current?.contains(target)) return;
      if (target.closest('[role="menu"], [role="listbox"], [data-side], [data-sonner-toast]')) return;
      useDockStore.getState().closePanel();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [active, panelRef, clusterRef]);
}
