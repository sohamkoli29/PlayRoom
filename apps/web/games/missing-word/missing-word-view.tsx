"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  MissingWordEvents,
  missingWordDragSchema,
  missingWordStateSchema,
  type MissingWordState,
} from "@playroom/shared";
import { Card, CardContent } from "@/components/ui/card";
import type { GameViewProps } from "@/games/types";
import { cn } from "@/lib/utils";

const COLORS = ["#10b981", "#3b82f6", "#f97316", "#ec4899", "#8b5cf6", "#eab308", "#06b6d4", "#ef4444"];

type Line = { from: number; to: number };

export default function MissingWordView({ youId, channel }: GameViewProps) {
  const [synced, setSynced] = useState<{ data: MissingWordState; endsAt: number | null; at: number } | null>(null);
  const [others, setOthers] = useState<Record<string, Line | null>>({});
  const [mine, setMine] = useState<Line | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const drag = useRef<Line | null>(null);
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    const offState = channel.on(MissingWordEvents.State, (raw) => {
      const parsed = missingWordStateSchema.safeParse(raw);
            if (!parsed.success) return;
      const at = Date.now();
      const ms = parsed.data.remainingMs;
      setSynced({ data: parsed.data, endsAt: ms === null ? null : at + ms, at });
    });
    const offDrag = channel.on(MissingWordEvents.Drag, (raw) => {
      const parsed = missingWordDragSchema.safeParse(raw);
      if (parsed.success) setOthers((o) => ({ ...o, [parsed.data.userId]: parsed.data.line }));
    });
    const offWrong = channel.on(MissingWordEvents.Wrong, () => {
      const ctx = audio.current;
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = 180;
      gain.gain.value = 0.08;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
      navigator.vibrate?.(150);
    });
    void channel.sync();
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => {
      offState();
      offDrag();
      offWrong();
      clearInterval(tick);
    };
  }, [channel]);

  if (!synced) return <p className="p-8 text-center text-sm text-muted-foreground">Getting ready…</p>;

   const { data, endsAt, at } = synced;
  const { size } = data;
  const left = endsAt === null ? null : Math.ceil(Math.max(0, endsAt - now) / 1000);
  const colorOf = (id: string) => COLORS[Math.max(0, data.scores.findIndex((s) => s.userId === id)) % COLORS.length]!;
  const nameOf = (id: string) => data.scores.find((s) => s.userId === id)?.name;

  function point(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const clamp = (v: number) => Math.min(size - 1, Math.max(0, Math.floor(v * size)));
    return { r: clamp((e.clientY - box.top) / box.height), c: clamp((e.clientX - box.left) / box.width) };
  }

  /** Snap the finger position to the nearest straight or diagonal line. */
  function snap(from: number, r: number, c: number) {
    const r0 = Math.floor(from / size);
    const c0 = from % size;
    const angle = Math.round(Math.atan2(r - r0, c - c0) / (Math.PI / 4)) * (Math.PI / 4);
    const dr = Math.round(Math.sin(angle));
    const dc = Math.round(Math.cos(angle));
    let steps = Math.max(Math.abs(r - r0), Math.abs(c - c0));
    const outside = (n: number) => n < 0 || n >= size;
    while (outside(r0 + dr * steps) || outside(c0 + dc * steps)) steps--;
    return (r0 + dr * steps) * size + c0 + dc * steps;
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    // Browsers only allow sound after a touch or click.
    audio.current ??= new AudioContext();
    void audio.current.resume();
    const { r, c } = point(e);
    const from = r * size + c;
    drag.current = { from, to: from };
    setMine(drag.current);
    channel.send(MissingWordEvents.Drag, drag.current);
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const { r, c } = point(e);
    const to = snap(drag.current.from, r, c);
    if (to === drag.current.to) return;
    drag.current = { from: drag.current.from, to };
    setMine(drag.current);
    channel.send(MissingWordEvents.Drag, drag.current);
  }

  function up(cancelled: boolean) {
    const line = drag.current;
    if (!line) return;
    drag.current = null;
    setMine(null);
    // Selecting a single cell just clears the outline for everyone.
    channel.send(MissingWordEvents.Select, cancelled ? { from: line.from, to: line.from } : line);
  }

  function capsule(key: string, line: Line, color: string, filled: boolean) {
    const x = (line.from % size) + 0.5;
    const y = Math.floor(line.from / size) + 0.5;
    const dx = (line.to % size) + 0.5 - x;
    const dy = Math.floor(line.to / size) + 0.5 - y;
    return (
      <rect
        key={key}
        x={x - 0.42}
        y={y - 0.42}
        width={Math.hypot(dx, dy) + 0.84}
        height={0.84}
        rx={0.42}
        transform={`rotate(${(Math.atan2(dy, dx) * 180) / Math.PI} ${x} ${y})`}
        fill={filled ? color : "none"}
        fillOpacity={0.35}
        stroke={color}
        strokeWidth={filled ? 0.05 : 0.1}
      />
    );
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 px-3 sm:px-6">
        <div data-dock-avoid className="flex justify-between font-semibold">
          <span>{data.category}</span>
                   <span className="font-mono tabular-nums">
            {left === null ? "No limit" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">Drag across the letters of a word.</p>

        <div
          className="relative mx-auto aspect-square w-full max-w-lg touch-none select-none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => up(false)}
          onPointerCancel={() => up(true)}
        >
          <div className="grid h-full" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
            {[...data.grid].map((letter, i) => (
              <span key={i} className="flex aspect-square items-center justify-center text-sm font-bold sm:text-xl">
                {letter}
              </span>
            ))}
          </div>
          <svg viewBox={`0 0 ${size} ${size}`} className="pointer-events-none absolute inset-0 h-full w-full">
            {data.words.map((w, i) =>
              w.foundBy && w.cells.length
                ? capsule(`found-${i}`, { from: w.cells[0]!, to: w.cells.at(-1)! }, colorOf(w.foundBy), true)
                : null,
            )}
            {Object.entries(others).map(([id, line]) =>
              line && id !== youId ? capsule(id, line, colorOf(id), false) : null,
            )}
            {mine && capsule("mine", mine, colorOf(youId), false)}
          </svg>
        </div>

        <ul className="grid grid-cols-2 gap-2 font-mono tracking-widest">
          {data.words.map((w, i) => (
            <li key={i} style={w.foundBy ? { color: colorOf(w.foundBy) } : undefined}>
              {w.hint}
              {w.foundBy && <span className="text-xs tracking-normal"> · {nameOf(w.foundBy)}</span>}
            </li>
          ))}
        </ul>

        <ul className="flex flex-wrap gap-3 text-sm" aria-label="Live scores">
          {[...data.scores].sort((a, b) => b.score - a.score).map((s) => (
            <li key={s.userId} className={cn("flex items-center gap-1", s.userId === youId && "font-semibold")}>
              <span className="size-3 rounded-full" style={{ background: colorOf(s.userId) }} />
              {s.name}: <b>{s.score}</b>
              {s.streak > 1 && now - at < s.streakMs && <span>🔥{s.streak}</span>}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}