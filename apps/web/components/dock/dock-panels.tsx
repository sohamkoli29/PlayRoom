"use client";

import { useRef, useState, type ReactNode } from "react";
import { motion, useDragControls } from "framer-motion";
import { Maximize2, Pin, PinOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { movedRect, resizedRect, type PanelId, type Rect, type Size } from "@/lib/dock-geometry";
import { cn } from "@/lib/utils";
import { useFocusTrap } from "./use-focus-trap";

export const PANEL_TITLES: Record<PanelId, string> = { call: "Audio & Cam", chat: "Chat" };

type HeaderProps = {
  panel: PanelId;
  pinned: boolean;
  onPin: (pinned: boolean) => void;
  onClose: () => void;
  /** Extra buttons (the call's grid/speaker toggle). */
  extra?: ReactNode;
  onExpand?: () => void;
  className?: string;
};

export function PanelHeader({ panel, pinned, onPin, onClose, extra, onExpand, className }: HeaderProps) {
  const title = PANEL_TITLES[panel];
  return (
    <div className={cn("flex items-center gap-1 border-b px-3 py-1.5", className)}>
      <h2 id={`dock-title-${panel}`} className="min-w-0 flex-1 truncate text-sm font-semibold">
        {title}
      </h2>
      {extra}
      {onExpand && (
        <Button size="icon-sm" variant="ghost" aria-label={`Expand ${title}`} onClick={onExpand}>
          <Maximize2 />
        </Button>
      )}
      <Button
        size="icon-sm"
        variant={pinned ? "secondary" : "ghost"}
        aria-label={pinned ? `Unpin ${title}` : `Pin ${title}`}
        aria-pressed={pinned}
        title={pinned ? "Unpin: close when you click elsewhere" : "Pin: keep open while you play"}
        onClick={() => onPin(!pinned)}
      >
        {pinned ? <PinOff /> : <Pin />}
      </Button>
      <Button size="icon-sm" variant="ghost" aria-label={`Close ${title}`} onClick={onClose}>
        <X />
      </Button>
    </div>
  );
}

type WindowProps = {
  panel: PanelId;
  rect: Rect;
  viewport: Size;
  onRect: (rect: Rect) => void;
  /** The panel header; it doubles as the drag handle. */
  header: ReactNode;
  children: ReactNode;
};

/**
 * A pinned panel on desktop: a small window that stays open while the player
 * uses the board. Drag it by the header, resize it from the corner handle; it
 * stays inside the viewport and the final spot is remembered.
 */
export function FloatingWindow({ panel, rect, viewport, onRect, header, children }: WindowProps) {
  const [live, setLive] = useState<Rect | null>(null);
  const gesture = useRef<{ kind: "move" | "resize"; x: number; y: number; from: Rect } | null>(null);
  const shown = live ?? rect;

  function begin(kind: "move" | "resize", event: React.PointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { kind, x: event.clientX, y: event.clientY, from: live ?? rect };
    event.preventDefault();
  }
  const onMoveDown = (event: React.PointerEvent<HTMLElement>) => {
    // Buttons in the header stay clickable.
    if (!(event.target as HTMLElement).closest("button")) begin("move", event);
  };
  const onResizeDown = (event: React.PointerEvent<HTMLElement>) => begin("resize", event);
  const move = (event: React.PointerEvent<HTMLElement>) => {
    const g = gesture.current;
    if (!g) return;
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    setLive(g.kind === "move" ? movedRect(g.from, dx, dy, viewport) : resizedRect(g.from, dx, dy, viewport, panel));
  };
  const end = () => {
    if (!gesture.current) return;
    gesture.current = null;
    if (live) onRect(live);
    setLive(null);
  };

  return (
    <section
      id={`dock-panel-${panel}`}
      aria-labelledby={`dock-title-${panel}`}
      className="pointer-events-auto fixed flex flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl"
      style={{ left: shown.x, top: shown.y, width: shown.width, height: shown.height }}
      data-dock-panel={panel}
      data-pinned
    >
      <div
        className="cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={onMoveDown}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        {header}
      </div>
      <div className="@container min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
      <div
        role="presentation"
        className="absolute right-0 bottom-0 size-4 cursor-nwse-resize touch-none"
        onPointerDown={onResizeDown}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <svg viewBox="0 0 16 16" className="size-4 text-muted-foreground" aria-hidden>
          <path d="M14 6 6 14M14 10l-4 4" stroke="currentColor" strokeWidth="1.5" fill="none" />
        </svg>
      </div>
    </section>
  );
}

type PopoverProps = {
  panel: PanelId;
  rect: Rect;
  header: ReactNode;
  children: ReactNode;
  panelRef: React.RefObject<HTMLElement | null>;
};

/** An unpinned panel on desktop, beside the bubble. Closes on outside click, Esc or the other panel. */
export function PopoverPanel({ panel, rect, header, children, panelRef }: PopoverProps) {
  useFocusTrap(panelRef, true);
  return (
    <motion.section
      ref={panelRef as React.RefObject<HTMLElement>}
      id={`dock-panel-${panel}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby={`dock-title-${panel}`}
      tabIndex={-1}
      className="pointer-events-auto fixed flex flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl outline-none"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
      transition={{ type: "spring", stiffness: 500, damping: 35 }}
      data-dock-panel={panel}
    >
      {header}
      <div className="@container min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
    </motion.section>
  );
}

type SheetProps = PopoverProps & { onClose: () => void; bottomInset: number };

/** Phones: a bottom sheet. Swipe the handle (or the header) down to close it. */
export function BottomSheet({ panel, header, children, panelRef, onClose, bottomInset }: SheetProps) {
  const controls = useDragControls();
  useFocusTrap(panelRef, true);
  const startDrag = (event: React.PointerEvent) => {
    if ((event.target as HTMLElement).closest("button")) return;
    controls.start(event);
  };
  return (
    <motion.section
      ref={panelRef as React.RefObject<HTMLElement>}
      id={`dock-panel-${panel}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby={`dock-title-${panel}`}
      tabIndex={-1}
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-10 flex max-h-[80dvh] min-h-[45dvh] flex-col rounded-t-2xl border bg-popover text-popover-foreground shadow-2xl outline-none"
      style={{ paddingBottom: bottomInset }}
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%", transition: { duration: 0.2 } }}
      transition={{ type: "spring", stiffness: 420, damping: 40 }}
      drag="y"
      dragControls={controls}
      dragListener={false}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.8 }}
      onDragEnd={(_, info) => {
        if (info.offset.y > 90 || info.velocity.y > 600) onClose();
      }}
      data-dock-panel={panel}
    >
      <div className="touch-none" onPointerDown={startDrag}>
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-muted-foreground/40" aria-hidden />
        {header}
      </div>
      <div className="@container min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
    </motion.section>
  );
}

/** Phones: a pinned panel shrinks to this strip above the bottom edge. */
export function MiniPanel({ panel, header, children }: { panel: PanelId; header: ReactNode; children: ReactNode }) {
  return (
    <section
      aria-labelledby={`dock-title-${panel}`}
      className="pointer-events-auto flex flex-col overflow-hidden rounded-xl border bg-popover/95 text-popover-foreground shadow-xl backdrop-blur"
      data-dock-panel={panel}
      data-mini
    >
      {header}
      <div className="@container p-2">{children}</div>
    </section>
  );
}
