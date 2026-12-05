"use client";

import { useId, type ReactNode } from "react";
import { ImageIcon } from "lucide-react";
import {
  CUT_STYLES,
  KNOB_STYLES,
  PIECE_COUNTS,
  TIME_LIMITS_MIN,
  jigsawSettingsSchema,
  type JigsawSettings,
} from "@playroom/shared";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { CUT_LABELS, KNOB_LABELS, timeLimitLabel } from "./labels";

type Props = {
  settings: unknown;
  disabled?: boolean;
  onChange: (next: JigsawSettings) => void;
};

// Select values are strings; these map them to labels for the trigger.
const pieceItems = Object.fromEntries(PIECE_COUNTS.map((n) => [String(n), `${n} pieces`]));
const knobItems: Record<string, string> = KNOB_LABELS;
const knobsPerEdgeItems = { "1": "1 per edge", "2": "2 per edge" };
const cutItems: Record<string, string> = CUT_LABELS;
const timeItems: Record<string, string> = {
  none: timeLimitLabel(null),
  ...Object.fromEntries(TIME_LIMITS_MIN.map((n) => [String(n), timeLimitLabel(n)])),
};

/** Host-only jigsaw settings. Every change is sent to the game server at once. */
export function JigsawSettingsPanel({ settings, disabled, onChange }: Props) {
  const current = jigsawSettingsSchema.parse(settings ?? {});
  const set = (patch: Partial<JigsawSettings>) => onChange({ ...current, ...patch });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
        <ImageIcon className="size-5 shrink-0" />
        Poster picker comes in Milestone 10
      </div>

      <Field label="Pieces">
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
                <SelectItem key={n} value={String(n)}>
                  {n} pieces
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>

      <Field label="Knob shape">
        {(id) => (
          <Select
            items={knobItems}
            value={current.knobStyle}
            onValueChange={(v) => v && set({ knobStyle: v as JigsawSettings["knobStyle"] })}
            disabled={disabled}
          >
            <SelectTrigger id={id} className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KNOB_STYLES.map((style) => (
                <SelectItem key={style} value={style}>
                  {KNOB_LABELS[style]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>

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

      <Field label="Cut style">
        {(id) => (
          <Select
            items={cutItems}
            value={current.cutStyle}
            onValueChange={(v) => v && set({ cutStyle: v as JigsawSettings["cutStyle"] })}
            disabled={disabled}
          >
            <SelectTrigger id={id} className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CUT_STYLES.map((style) => (
                <SelectItem key={style} value={style}>
                  {CUT_LABELS[style]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>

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

      <Field label="Rotate pieces (90° steps)">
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

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor={id} className="font-normal text-muted-foreground">
        {label}
      </Label>
      {children(id)}
    </div>
  );
}
