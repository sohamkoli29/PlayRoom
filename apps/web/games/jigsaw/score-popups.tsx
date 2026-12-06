"use client";

import { useEffect, useRef } from "react";
import Konva from "konva";
import { Group, Text } from "react-konva";
import { SEAT_COLOURS } from "@playroom/shared";
import { useJigsawStore, type ScorePopup } from "@/store/jigsaw-store";

const RISE_PX = 36;
const DURATION_S = 1.2;

/** Floating "+15" (and "×1.5") popups where points were scored, seen by everyone. */
export function ScorePopups() {
  const popups = useJigsawStore((s) => s.popups);
  const seats = useJigsawStore((s) => s.seats);
  const remove = useJigsawStore((s) => s.removePopup);
  return (
    <>
      {popups.map((popup) => {
        const seat = seats.find((s) => s.userId === popup.by);
        return (
          <Popup key={popup.key} popup={popup} colour={SEAT_COLOURS[seat?.colour ?? 0] ?? SEAT_COLOURS[0]} onDone={remove} />
        );
      })}
    </>
  );
}

function Popup({ popup, colour, onDone }: { popup: ScorePopup; colour: string; onDone: (key: number) => void }) {
  const ref = useRef<Konva.Group>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    // Same size on screen at any zoom: undo the stage's scale.
    const scale = 1 / (node.getStage()?.scaleX() ?? 1);
    node.scale({ x: scale, y: scale });
    const tween = new Konva.Tween({
      node,
      duration: DURATION_S,
      y: popup.y - RISE_PX * scale,
      opacity: 0,
      easing: Konva.Easings.EaseIn,
      onFinish: () => onDone(popup.key),
    });
    tween.play();
    return () => tween.destroy();
  }, [popup, onDone]);

  const boosted = popup.multiplier > 1;
  const label = `+${popup.points}${boosted ? ` ×${popup.multiplier}` : ""}`;
  const width = 120;
  return (
    <Group ref={ref} x={popup.x} y={popup.y} listening={false}>
      <Text
        text={label}
        width={width}
        offsetX={width / 2}
        offsetY={12}
        align="center"
        fontSize={boosted ? 24 : 20}
        fontStyle="bold"
        fill={colour}
        stroke="white"
        strokeWidth={4}
        fillAfterStrokeEnabled
        shadowColor="black"
        shadowOpacity={0.25}
        shadowBlur={4}
      />
    </Group>
  );
}
