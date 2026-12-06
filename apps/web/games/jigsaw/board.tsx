"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Konva from "konva";
import { Image as KonvaImage, Layer, Rect, Stage } from "react-konva";
import { toast } from "sonner";
import { JIGSAW_MOVES_PER_SEC, type JigsawSeat } from "@playroom/shared";
import type { Puzzle } from "@playroom/jigsaw-core";
import { useJigsawStore } from "@/store/jigsaw-store";
import { NodeAnimator } from "./animator";
import { BoardHud } from "./board-hud";
import { Glow, HeldOutlines } from "./overlays";
import { ScorePopups } from "./score-popups";
import { PieceNode, type PieceHandlers } from "./piece-node";
import { useHtmlImage } from "./use-html-image";
import { fitView, zoomAt, type View } from "./viewport";

// Keep hit-testing on while the stage pans, so a second finger can start a pinch.
Konva.hitOnDragEnabled = true;

const MOVE_INTERVAL_MS = 1000 / JIGSAW_MOVES_PER_SEC;

/** Multiplayer link: the board sends grabs, moves and drops; the server decides. */
export type BoardNet = {
  youId: string;
  grab: (pieceId: number) => void;
  move: (pieceId: number, x: number, y: number) => void;
  drop: (pieceId: number, x: number, y: number) => void;
};

type Props = {
  puzzle: Puzzle;
  imageSrc: string;
  ghostImage: boolean;
  debug?: boolean;
  /** Multiplayer: present in a room, absent in the single-player sandbox. */
  net?: BoardNet;
  /** Shown on the finish card, e.g. "New puzzle". */
  onRestart?: () => void;
};

type DragState = {
  id: number;
  members: number[];
  starts: Map<number, Konva.Vector2d>;
  /** Refused (someone else holds it): don't send a drop, glide back instead. */
  cancelled: boolean;
  lastSent: number;
  trailing: ReturnType<typeof setTimeout> | null;
};

function seatName(seats: JigsawSeat[], userId: string | null) {
  return seats.find((s) => s.userId === userId)?.name ?? "another player";
}

/**
 * The jigsaw board. Everything is in board units (image pixels) and one Stage
 * transform maps it to the screen. Piece nodes are moved imperatively: by the
 * local drag, or gliding to the store's positions (remote moves and snaps).
 */
export function JigsawBoard({ puzzle, imageSrc, ghostImage, debug = false, net, onRestart }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const overlayRef = useRef<Konva.Layer>(null);
  const nodes = useRef(new Map<number, Konva.Group>());
  const drag = useRef<DragState | null>(null);
  const netRef = useRef(net);
  useLayoutEffect(() => {
    netRef.current = net;
  }, [net]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { image, error } = useHtmlImage(imageSrc);

  const animatorRef = useRef<NodeAnimator | null>(null);
  useEffect(() => {
    const animator = new NodeAnimator(nodes.current, () => overlayRef.current?.batchDraw());
    animatorRef.current = animator;
    return () => {
      animator.stop();
      animatorRef.current = null;
    };
  }, []);

  const loaded = useJigsawStore((s) => s.puzzle === puzzle);
  const locked = useJigsawStore((s) => s.locked);
  const glow = useJigsawStore((s) => s.glow);
  const clearGlow = useJigsawStore((s) => s.clearGlow);

  // Single player loads its own board; in a room the server's snapshot does.
  useEffect(() => {
    if (!net) useJigsawStore.getState().load(puzzle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle]);

  /** Ends the local drag without a drop, and glides its pieces back. */
  const cancelDrag = useCallback(() => {
    const d = drag.current;
    if (!d || d.cancelled) return;
    d.cancelled = true;
    if (d.trailing) clearTimeout(d.trailing);
    nodes.current.get(d.id)?.stopDrag();
  }, []);

  // Keep nodes in step with the store: glide to new positions, sink placed pieces,
  // lift groups someone else picks up, and drop our drag if it's refused.
  useEffect(
    () =>
      useJigsawStore.subscribe((s, prev) => {
        const dragging = drag.current && !drag.current.cancelled ? new Set(drag.current.members) : null;
        if (s.positions !== prev.positions) {
          s.positions.forEach((p, id) => {
            if (dragging?.has(id)) return;
            const node = nodes.current.get(id);
            if (node && (node.x() !== p.x || node.y() !== p.y)) animatorRef.current?.to(id, p);
          });
        }
        if (s.locked !== prev.locked) {
          s.locked.forEach((isLocked, id) => {
            if (isLocked && !prev.locked[id]) nodes.current.get(id)?.moveToBottom();
          });
        }
        if (s.held !== prev.held && s.board) {
          for (const [pieceId, by] of Object.entries(s.held)) {
            if (prev.held[Number(pieceId)] === by || by === netRef.current?.youId) continue;
            const members = s.board.groupMembers(Number(pieceId));
            for (const m of members) nodes.current.get(m)?.moveToTop();
            if (dragging && members.some((m) => dragging.has(m))) {
              cancelDrag();
              toast(`Held by ${seatName(s.seats, by)}`);
            }
          }
          overlayRef.current?.batchDraw();
        }
        if (s.denied !== prev.denied && s.denied && s.board) {
          const members = s.board.groupMembers(s.denied.pieceId);
          if (drag.current && members.includes(drag.current.id)) cancelDrag();
          if (s.denied.heldBy) toast(`Held by ${seatName(s.seats, s.denied.heldBy)}`);
        }
      }),
    [cancelDrag],
  );

  // Track the container's size; the Stage fills it.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ width: Math.floor(width), height: Math.floor(height) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // --- view: zoom, pan and fit -------------------------------------------
  const minScale = useCallback(
    () => fitView(puzzle.bounds, size.width, size.height).scale * 0.5,
    [puzzle.bounds, size.width, size.height],
  );

  const applyView = useCallback((view: View) => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.scale({ x: view.scale, y: view.scale });
    stage.position({ x: view.x, y: view.y });
  }, []);

  const currentView = useCallback((): View => {
    const stage = stageRef.current;
    return stage ? { scale: stage.scaleX(), x: stage.x(), y: stage.y() } : { scale: 1, x: 0, y: 0 };
  }, []);

  const fit = useCallback(() => {
    if (size.width > 0 && size.height > 0) applyView(fitView(puzzle.bounds, size.width, size.height));
  }, [applyView, puzzle.bounds, size.width, size.height]);

  // Fit when a new puzzle arrives, and once the container has a size.
  const hasSize = size.width > 0 && size.height > 0;
  useEffect(() => {
    if (hasSize) fit();
    // Refit only on a new puzzle, not on every resize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle, hasSize]);

  const zoomBy = useCallback(
    (factor: number) =>
      applyView(zoomAt(currentView(), factor, size.width / 2, size.height / 2, minScale())),
    [applyView, currentView, minScale, size.width, size.height],
  );

  const onWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const pointer = stageRef.current?.getPointerPosition();
    if (!pointer) return;
    // Smooth for trackpads (small deltas), ~10% per notch for mouse wheels.
    // Trackpad pinches arrive as ctrl+wheel with small deltas, so they get more weight.
    const weight = e.evt.ctrlKey ? 0.01 : 0.0015;
    const factor = Math.exp(-Math.max(-100, Math.min(100, e.evt.deltaY)) * weight);
    applyView(zoomAt(currentView(), factor, pointer.x, pointer.y, minScale()));
  };

  // Two-finger pinch zoom (with pan); one finger drags a piece or pans.
  const pinch = useRef<{ dist: number; center: Konva.Vector2d } | null>(null);
  const onTouchMove = (e: Konva.KonvaEventObject<TouchEvent>) => {
    const [t1, t2] = [e.evt.touches[0], e.evt.touches[1]];
    const stage = stageRef.current;
    if (!stage || !t1 || !t2) return;
    e.evt.preventDefault();
    // A second finger ends any piece drag or pan in progress.
    if (drag.current) nodes.current.get(drag.current.id)?.stopDrag();
    if (stage.isDragging()) stage.stopDrag();

    const rect = stage.container().getBoundingClientRect();
    const p1 = { x: t1.clientX - rect.left, y: t1.clientY - rect.top };
    const p2 = { x: t2.clientX - rect.left, y: t2.clientY - rect.top };
    const center = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    const last = pinch.current;
    pinch.current = { dist, center };
    if (!last || last.dist === 0) return;

    const view = zoomAt(currentView(), dist / last.dist, last.center.x, last.center.y, minScale());
    applyView({ ...view, x: view.x + center.x - last.center.x, y: view.y + center.y - last.center.y });
  };
  const onTouchEnd = () => {
    pinch.current = null;
  };

  // --- pieces: drag, snap, join -------------------------------------------
  const handlers = useMemo<PieceHandlers>(() => {
    const sendMove = (d: DragState) => {
      const node = nodes.current.get(d.id);
      if (!node || d.cancelled) return;
      d.lastSent = performance.now();
      netRef.current?.move(d.id, node.x(), node.y());
    };
    return {
      register: (id, node) => {
        if (!node) {
          nodes.current.delete(id);
          return;
        }
        nodes.current.set(id, node);
        const at = useJigsawStore.getState().positions[id];
        if (at) node.position(at);
      },
      onDragStart: (id) => {
        const store = useJigsawStore.getState();
        const members = store.groupMembers(id);
        const starts = new Map<number, Konva.Vector2d>();
        for (const m of members) {
          const node = nodes.current.get(m);
          animatorRef.current?.cancel(m);
          if (!node) continue;
          starts.set(m, node.position());
          node.moveToTop();
        }
        nodes.current.get(id)?.moveToTop();
        drag.current = { id, members, starts, cancelled: false, lastSent: 0, trailing: null };

        const n = netRef.current;
        if (!n) return;
        // Already held by someone else as far as we know: don't even ask.
        const holder = Object.entries(store.held).find(
          ([pieceId, by]) => by !== n.youId && members.includes(Number(pieceId)),
        );
        if (holder) {
          cancelDrag();
          toast(`Held by ${seatName(store.seats, holder[1])}`);
          return;
        }
        n.grab(id);
      },
      onDragMove: (id) => {
        const d = drag.current;
        const node = nodes.current.get(id);
        const start = d?.starts.get(id);
        if (!d || !node || !start) return;
        if (d.members.length > 1) {
          const dx = node.x() - start.x;
          const dy = node.y() - start.y;
          for (const m of d.members) {
            if (m === id) continue;
            const s = d.starts.get(m);
            if (s) nodes.current.get(m)?.position({ x: s.x + dx, y: s.y + dy });
          }
        }
        if (!netRef.current || d.cancelled) return;
        // At most 20 moves a second, always ending on the latest position.
        const wait = MOVE_INTERVAL_MS - (performance.now() - d.lastSent);
        if (wait <= 0) {
          if (d.trailing) clearTimeout(d.trailing);
          d.trailing = null;
          sendMove(d);
        } else if (!d.trailing) {
          d.trailing = setTimeout(() => {
            d.trailing = null;
            if (drag.current === d) sendMove(d);
          }, wait);
        }
      },
      onDragEnd: (id) => {
        const d = drag.current;
        drag.current = null;
        const node = nodes.current.get(id);
        if (!node || !d) return;
        if (d.trailing) clearTimeout(d.trailing);
        const store = useJigsawStore.getState();

        if (d.cancelled) {
          // Glide back to where the store (the server) says the group is.
          for (const m of d.members) {
            const p = store.positions[m];
            if (p) animatorRef.current?.to(m, p);
          }
          return;
        }
        const n = netRef.current;
        if (n) {
          // Optimistic: keep the group where it was dropped; the server's answer
          // (moved, snapped or placed) glides it to the final spot.
          n.drop(id, node.x(), node.y());
          store.moveGroup(id, node.x(), node.y());
          return;
        }
        const result = store.drop(id, node.x(), node.y());
        if (result.kind === "placed") {
          for (const m of result.pieceIds) nodes.current.get(m)?.moveToBottom();
        }
        if (result.kind !== "moved") useJigsawStore.setState({ glow: { key: Date.now(), ids: result.pieceIds } });
      },
    };
  }, [cancelDrag]);

  const ready = loaded && image !== null;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full touch-none overflow-hidden rounded-xl bg-muted select-none"
    >
      {hasSize && (
        <Stage
          ref={stageRef}
          width={size.width}
          height={size.height}
          draggable
          onWheel={onWheel}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onDragStart={(e) => {
            if (e.target === stageRef.current) e.target.container().style.cursor = "grabbing";
          }}
          onDragEnd={(e) => {
            if (e.target === stageRef.current) e.target.container().style.cursor = "";
          }}
        >
          {/* Board frame and ghost image: never hit, so drags there pan the view. */}
          <Layer listening={false}>
            <Rect
              width={puzzle.width}
              height={puzzle.height}
              fill="rgba(255, 255, 255, 0.55)"
              stroke="rgba(15, 23, 42, 0.35)"
              strokeWidth={2}
              strokeScaleEnabled={false}
              shadowColor="black"
              shadowOpacity={0.12}
              shadowBlur={16}
            />
            {ghostImage && image && (
              <KonvaImage image={image} width={puzzle.width} height={puzzle.height} opacity={0.2} />
            )}
          </Layer>

          <Layer>
            {ready &&
              puzzle.pieces.map((piece) => (
                <PieceNode
                  key={`${puzzle.seed}-${piece.id}`}
                  piece={piece}
                  image={image}
                  boardWidth={puzzle.width}
                  boardHeight={puzzle.height}
                  locked={locked[piece.id] ?? false}
                  debug={debug}
                  handlers={handlers}
                />
              ))}
          </Layer>

          <Layer ref={overlayRef} listening={false}>
            {net && ready && <HeldOutlines puzzle={puzzle} nodes={nodes} youId={net.youId} />}
            {glow && <Glow key={glow.key} puzzle={puzzle} ids={glow.ids} nodes={nodes} onDone={clearGlow} />}
            {net && ready && <ScorePopups />}
          </Layer>
        </Stage>
      )}

      <BoardHud
        total={puzzle.pieces.length}
        loading={!ready && !error}
        error={error ? "The puzzle image didn't load." : null}
        showFinishCard={!net}
        onFit={fit}
        onZoomIn={() => zoomBy(1.25)}
        onZoomOut={() => zoomBy(0.8)}
        onRestart={onRestart}
      />
    </div>
  );
}
