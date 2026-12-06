"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MessageSquare, Plus, Video } from "lucide-react";
import {
  BUBBLE_SIZE,
  GAP,
  SUB_BUBBLE_SIZE,
  isLeft,
  isTop,
  nearestCorner,
  type Corner,
  type PanelId,
  type Rect,
  type Viewport,
} from "@/lib/dock-geometry";
import { cn } from "@/lib/utils";
import { useDockStore } from "@/store/dock-store";

const PREVIEW_MS = 3_000;
const DRAG_THRESHOLD = 6;
const SPRING = { type: "spring", stiffness: 520, damping: 32 } as const;

type Props = {
  /** Top-left of the main bubble on screen (already shifted clear of the scoreboard and timer). */
  at: { x: number; y: number };
  corner: Corner;
  viewport: Viewport;
  draggable: boolean;
  /** Which panels are showing (popover, sheet or pinned), for aria-expanded. */
  shown: Record<PanelId, boolean>;
  onToggle: (panel: PanelId) => void;
  onOpenChat: () => void;
  onDrop: (corner: Corner) => void;
  /** Lets the dock treat clicks on the bubbles as "inside". */
  clusterRef: React.RefObject<HTMLDivElement | null>;
};

/**
 * The "+" bubble: tap to show the Audio & Cam and Chat sub-bubbles, drag to move
 * it (it snaps to the nearest corner). Shows my muted mic, anyone speaking and
 * unread chat while collapsed; the sub-bubbles show the same states one by one.
 */
export function DockBubble({
  at,
  corner,
  viewport,
  draggable,
  shown,
  onToggle,
  onOpenChat,
  onDrop,
  clusterRef,
}: Props) {
  const expanded = useDockStore((s) => s.expanded);
  const setExpanded = useDockStore((s) => s.setExpanded);
  const micMuted = useDockStore((s) => s.micMuted);
  const speaking = useDockStore((s) => s.speaking);
  const unread = useDockStore((s) => s.unread);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const gesture = useRef<{ id: number; startX: number; startY: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const pos = drag ?? at;
  const up = !isTop(corner);
  const subs: { id: PanelId; label: string; icon: ReactNode }[] = [
    { id: "call", label: "Audio & Cam", icon: <Video className="size-5" /> },
    { id: "chat", label: "Chat", icon: <MessageSquare className="size-5" /> },
  ];

  function onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (!draggable || event.button !== 0) return;
    // Capture straight away, so a quick flick that leaves the bubble still drags it.
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false };
  }
  function onPointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    const dx = event.clientX - g.startX;
    const dy = event.clientY - g.startY;
    if (!g.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    g.moved = true;
    setDrag({
      x: Math.min(Math.max(at.x + dx, 0), viewport.width - BUBBLE_SIZE),
      y: Math.min(Math.max(at.y + dy, 0), viewport.height - BUBBLE_SIZE),
    });
  }
  function onPointerUp() {
    const g = gesture.current;
    gesture.current = null;
    if (!g?.moved || !drag) return;
    suppressClick.current = true;
    onDrop(nearestCorner({ x: drag.x + BUBBLE_SIZE / 2, y: drag.y + BUBBLE_SIZE / 2 }, viewport));
    setDrag(null);
  }
  function onClick() {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    setExpanded(!expanded);
  }

  const statusLabel = [
    micMuted && "your mic is muted",
    speaking && "someone is speaking",
    unread > 0 && `${unread} unread ${unread === 1 ? "message" : "messages"}`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <motion.div
      ref={clusterRef}
      className="pointer-events-none absolute top-0 left-0"
      style={{ width: BUBBLE_SIZE, height: BUBBLE_SIZE }}
      initial={false}
      animate={{ x: pos.x, y: pos.y }}
      transition={drag ? { duration: 0 } : SPRING}
      data-dock-cluster
    >
      <div id="dock-actions" role="group" aria-label="Call and chat panels" className="contents">
        <AnimatePresence>
          {expanded &&
            subs.map((sub, i) => {
              const offset = (i + 1) * (SUB_BUBBLE_SIZE + GAP);
              return (
                <motion.button
                  key={sub.id}
                  type="button"
                  className={cn(
                    "pointer-events-auto absolute flex items-center justify-center rounded-full border bg-background text-foreground shadow-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/60",
                    shown[sub.id] && "bg-primary text-primary-foreground",
                  )}
                  style={{
                    width: SUB_BUBBLE_SIZE,
                    height: SUB_BUBBLE_SIZE,
                    left: (BUBBLE_SIZE - SUB_BUBBLE_SIZE) / 2,
                    top: up ? -offset + (BUBBLE_SIZE - SUB_BUBBLE_SIZE) : offset,
                  }}
                  initial={{ opacity: 0, scale: 0.4, y: up ? offset * 0.6 : -offset * 0.6 }}
                  animate={{ opacity: 1, scale: 1, y: 0, transition: { ...SPRING, delay: i * 0.04 } }}
                  exit={{
                    opacity: 0,
                    scale: 0.4,
                    y: up ? offset * 0.6 : -offset * 0.6,
                    transition: { duration: 0.15 },
                  }}
                  aria-label={subLabel(sub.label, sub.id, { micMuted, speaking, unread })}
                  aria-expanded={shown[sub.id]}
                  aria-controls={shown[sub.id] ? `dock-panel-${sub.id}` : undefined}
                  title={sub.label}
                  onClick={() => onToggle(sub.id)}
                >
                  {sub.icon}
                  {sub.id === "call" && <StatusMarks micMuted={micMuted} speaking={speaking} />}
                  {sub.id === "chat" && <UnreadBadge count={unread} />}
                </motion.button>
              );
            })}
        </AnimatePresence>
      </div>

      <button
        type="button"
        className="pointer-events-auto relative flex size-full touch-none items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl outline-none select-none focus-visible:ring-4 focus-visible:ring-ring/60"
        aria-label={`Call and chat${statusLabel ? `: ${statusLabel}` : ""}`}
        aria-expanded={expanded}
        aria-controls="dock-actions"
        title={draggable ? "Call and chat (drag to move)" : "Call and chat"}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          gesture.current = null;
          setDrag(null);
        }}
        onClick={onClick}
      >
        <motion.span animate={{ rotate: expanded ? 45 : 0 }} transition={SPRING} className="flex">
          <Plus className="size-7" aria-hidden />
        </motion.span>
        {!expanded && (
          <>
            <StatusMarks micMuted={micMuted} speaking={speaking} />
            <UnreadBadge count={unread} />
          </>
        )}
      </button>

      <ChatPreview corner={corner} onOpen={onOpenChat} />
    </motion.div>
  );
}

function subLabel(label: string, id: PanelId, s: { micMuted: boolean; speaking: boolean; unread: number }) {
  const states =
    id === "call"
      ? [s.micMuted && "mic muted", s.speaking && "someone is speaking"]
      : [s.unread > 0 && `${s.unread} unread`];
  const extra = states.filter(Boolean).join(", ");
  return extra ? `${label}: ${extra}` : label;
}

/** Red dot for a muted mic, soft pulsing ring while anyone speaks. */
function StatusMarks({ micMuted, speaking }: { micMuted: boolean; speaking: boolean }) {
  return (
    <>
      {speaking && (
        <span
          className="pointer-events-none absolute -inset-1 animate-pulse rounded-full ring-4 ring-emerald-400/70"
          data-testid="dock-speaking"
          aria-hidden
        />
      )}
      {micMuted && (
        <span
          className="pointer-events-none absolute top-0 left-0 size-3.5 rounded-full bg-red-600 ring-2 ring-background"
          data-testid="dock-muted"
          aria-hidden
        />
      )}
    </>
  );
}

function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      className="pointer-events-none absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold text-white tabular-nums ring-2 ring-background"
      data-testid="dock-unread"
      aria-hidden
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** "Aayu: nice!" beside the bubble for 3 s; clicking it opens the chat. */
function ChatPreview({ corner, onOpen }: { corner: Corner; onOpen: () => void }) {
  const preview = useDockStore((s) => s.preview);
  const setPreview = useDockStore((s) => s.setPreview);
  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => setPreview(null), PREVIEW_MS);
    return () => clearTimeout(timer);
  }, [preview, setPreview]);

  const left = isLeft(corner);
  return (
    <AnimatePresence>
      {preview && (
        <motion.button
          key={preview.id}
          type="button"
          className={cn(
            "pointer-events-auto absolute top-1/2 flex max-w-[min(18rem,calc(100vw-6rem))] -translate-y-1/2 items-center gap-1 rounded-full border bg-background px-3 py-2 text-left text-sm whitespace-nowrap shadow-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/60",
            left ? "left-full ml-3" : "right-full mr-3",
          )}
          initial={{ opacity: 0, x: left ? -8 : 8 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0 }}
          onClick={onOpen}
          data-testid="dock-preview"
        >
          <span className="font-semibold">{preview.name}:</span>
          <span className="truncate">{preview.text}</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

export function bubbleRect(at: { x: number; y: number }): Rect {
  return { x: at.x, y: at.y, width: BUBBLE_SIZE, height: BUBBLE_SIZE };
}
