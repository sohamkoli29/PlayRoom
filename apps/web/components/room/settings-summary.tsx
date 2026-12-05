import { jigsawSettingsSchema, type JigsawSettings } from "@playroom/shared";
import { getPoster } from "@/lib/posters";

const KNOB_LABELS: Record<JigsawSettings["knobStyle"], string> = {
  classic: "Classic",
  peanut: "Peanut",
  round: "Round bubble",
  square: "Square (no knobs)",
  mixed: "Mixed random",
};
const CUT_LABELS: Record<JigsawSettings["cutStyle"], string> = {
  grid: "Straight grid",
  wavy: "Wavy grid",
  random: "Random cuts",
};

function jigsawRows(s: JigsawSettings): [string, string][] {
  const image =
    s.image.source === "poster"
      ? `Poster: ${getPoster(s.image.slug)?.title ?? s.image.slug}`
      : "Uploaded photo";
  return [
    ["Image", image],
    ["Pieces", String(s.pieceCount)],
    ["Knob shape", KNOB_LABELS[s.knobStyle]],
    ["Knobs per edge", String(s.knobsPerEdge)],
    ["Cut style", CUT_LABELS[s.cutStyle]],
    ["Rotation", s.rotation ? "90° steps" : "Off"],
    ["Ghost image", s.ghostImage ? "On" : "Off"],
    ["Time limit", s.timeLimit === null ? "None" : `${s.timeLimit} min`],
  ];
}

/** Read-only view of the room's settings (editing arrives with the live lobby). */
export function SettingsSummary({ gameSlug, settings }: { gameSlug: string; settings: unknown }) {
  const parsed = gameSlug === "jigsaw" ? jigsawSettingsSchema.safeParse(settings) : null;
  if (!parsed?.success) {
    return <p className="text-sm text-muted-foreground">Default settings.</p>;
  }
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
      {jigsawRows(parsed.data).map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
