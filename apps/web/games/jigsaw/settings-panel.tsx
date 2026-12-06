"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import {
  CUT_STYLES,
  KNOB_STYLES,
  PIECE_COUNTS,
  TIME_LIMITS_MIN,
  TOUCH_MAX_PIECES,
  jigsawSettingsSchema,
  type AckResponse,
  type JigsawSettings,
} from "@playroom/shared";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useIsTouch } from "@/lib/use-media-query";
import { ImagePicker } from "./image-picker";
import { timeLimitLabel } from "./labels";
import { CutOverlayPreview, ShapeChoices } from "./settings-previews";

type Props = {
  code: string;
  settings: unknown;
  disabled?: boolean;
  /** Host-only one-off message, e.g. "Pick a new photo or poster". */
  hostNotice?: string | null;
  onChange: (next: JigsawSettings) => Promise<AckResponse>;
};

const SHORT_KNOB_LABELS: Record<JigsawSettings["knobStyle"], string> = {
  classic: "Classic",
  peanut: "Peanut",
  round: "Round",
  square: "Square",
  weave: "Weave",
  mixed: "Mixed",
};
const SHORT_CUT_LABELS: Record<JigsawSettings["cutStyle"], string> = {
  grid: "Straight",
  wavy: "Wavy",
  random: "Random",
};

// Select values are strings; these map them to labels for the trigger.
const pieceItems = Object.fromEntries(PIECE_COUNTS.map((n) => [String(n), `${n} pieces`]));
const knobsPerEdgeItems = { "1": "1 per edge", "2": "2 per edge" };
const timeItems: Record<string, string> = {
  none: timeLimitLabel(null),
  ...Object.fromEntries(TIME_LIMITS_MIN.map((n) => [String(n), timeLimitLabel(n)])),
};

/**
 * Host-only jigsaw settings: the picture (posters or a temporary upload), the
 * cut, and the rules. Every change is sent to the game server at once; shape
 * and cut choices show a sample piece, and the picture shows the cut lines.
 */
export function JigsawSettingsPanel({ code, settings, disabled, hostNotice, onChange }: Props) {
  const current = jigsawSettingsSchema.parse(settings ?? {});
  const set = (patch: Partial<JigsawSettings>) => {
    void onChange({ ...current, ...patch }).then((result) => {
      if (!result.ok) toast.error(result.error);
    });
  };

  // Phones and tablets get at most 100 pieces; a bigger count picked elsewhere is lowered once.
  const touch = useIsTouch();
  const tooBig = touch && current.pieceCount > TOUCH_MAX_PIECES;
  const lowered = useRef(false);
  useEffect(() => {
    if (!tooBig || disabled || lowered.current) return;
    lowered.current = true;
    void onChange({ ...current, pieceCount: TOUCH_MAX_PIECES }).then((result) => {
      if (result.ok) toast(`Lowered to ${TOUCH_MAX_PIECES} pieces: bigger puzzles lag on phones and tablets.`);
    });
  }, [tooBig, disabled, current, onChange]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label className="text-muted-foreground">Picture</Label>
        {hostNotice && (
          <p role="status" className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
            {hostNotice}
          </p>
        )}
        <ImagePicker
          code={code}
          image={current.image}
          editable
          disabled={disabled}
          onPick={(image) => onChange({ ...current, image })}
        />
        <CutOverlayPreview settings={current} />
      </div>

      <Field
        label="Pieces"
        hint={touch ? `Up to ${TOUCH_MAX_PIECES} on phones and tablets, so the board stays smooth` : undefined}
      >
        {(id) => (
          <Select
            items={pieceItems}
            value={String(current.pieceCount)}
            onValueChange={(v) => v && set({ pieceCount: Number(v) })}
            disabled={disabled}
          >
            <SelectTrigger id={id} className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PIECE_COUNTS.map((n) => (
                <SelectItem key={n} value={String(n)} disabled={touch && n > TOUCH_MAX_PIECES}>
                  {n} pieces{touch && n > TOUCH_MAX_PIECES ? " (desktop only)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>

      <div className="flex flex-col gap-1.5">
        <Label className="font-normal text-muted-foreground">Knob shape</Label>
        <ShapeChoices
          label="Knob shape"
          options={KNOB_STYLES}
          value={current.knobStyle}
          labels={SHORT_KNOB_LABELS}
          disabled={disabled}
          preview={(knobStyle) => ({ knobStyle, cutStyle: "grid", knobsPerEdge: current.knobsPerEdge })}
          onChange={(knobStyle) => set({ knobStyle })}
        />
      </div>

      <Field label="Knobs per edge">
        {(id) => (
          <Select
            items={knobsPerEdgeItems}
            value={String(current.knobsPerEdge)}
            onValueChange={(v) => v && set({ knobsPerEdge: v === "2" ? 2 : 1 })}
            disabled={disabled}
          >
            <SelectTrigger id={id} className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">1 per edge</SelectItem>
              <SelectItem value="2">2 per edge</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>

      <div className="flex flex-col gap-1.5">
        <Label className="font-normal text-muted-foreground">Cut style</Label>
        <ShapeChoices
          label="Cut style"
          options={CUT_STYLES}
          value={current.cutStyle}
          labels={SHORT_CUT_LABELS}
          disabled={disabled}
          preview={(cutStyle) => ({ knobStyle: current.knobStyle, cutStyle, knobsPerEdge: current.knobsPerEdge })}
          onChange={(cutStyle) => set({ cutStyle })}
        />
      </div>

      <Field label="Time limit">
        {(id) => (
          <Select
            items={timeItems}
            value={current.timeLimit === null ? "none" : String(current.timeLimit)}
            onValueChange={(v) => v && set({ timeLimit: v === "none" ? null : Number(v) })}
            disabled={disabled}
          >
            <SelectTrigger id={id} className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(timeItems).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>

      <Field label="Rotate pieces (90° steps)" hint="Turn with right-click, R or the ↻ handle">
        {(id) => (
          <Switch
            id={id}
            checked={current.rotation}
            onCheckedChange={(checked) => set({ rotation: checked })}
            disabled={disabled}
          />
        )}
      </Field>

      <Field label="Ghost image on board">
        {(id) => (
          <Switch
            id={id}
            checked={current.ghostImage}
            onCheckedChange={(checked) => set({ ghostImage: checked })}
            disabled={disabled}
          />
        )}
      </Field>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor={id} className="flex flex-col items-start gap-0.5 font-normal text-muted-foreground">
        {label}
        {hint && <span className="text-xs">{hint}</span>}
      </Label>
      {children(id)}
    </div>
  );
}
