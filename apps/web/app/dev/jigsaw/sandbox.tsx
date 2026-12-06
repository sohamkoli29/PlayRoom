"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Shuffle } from "lucide-react";
import { normalizeSeed, randomSeed } from "@playroom/jigsaw-core";
import { GameLoading } from "@/components/room/game-loading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { CUT_STYLES, KNOB_STYLES, type JigsawSettings } from "@playroom/shared";
import { buildPuzzle } from "@/games/jigsaw/build-puzzle";
import { CUT_LABELS, KNOB_LABELS } from "@/games/jigsaw/labels";
import { POSTERS, posterOrDefault } from "@/lib/posters";

const JigsawBoard = dynamic(() => import("@/games/jigsaw/board").then((m) => m.JigsawBoard), {
  ssr: false,
  loading: GameLoading,
});

const MIN_PIECES = 12;
const MAX_PIECES = 300;
const posterItems = Object.fromEntries(POSTERS.map((p) => [p.slug, p.title]));
const knobItems: Record<string, string> = KNOB_LABELS;
const cutItems: Record<string, string> = CUT_LABELS;
const perEdgeItems = { "1": "1 per edge", "2": "2 per edge" };

type Params = {
  seed: number;
  poster: string;
  pieces: number;
  knob: JigsawSettings["knobStyle"];
  perEdge: JigsawSettings["knobsPerEdge"];
  cut: JigsawSettings["cutStyle"];
  rotation: boolean;
  ghost: boolean;
  debug: boolean;
};

const oneOf = <T extends string>(options: readonly T[], value: string | null, fallback: T): T =>
  (options as readonly string[]).includes(value ?? "") ? (value as T) : fallback;

/** Reads the sandbox settings from the URL, so a reload gives the same puzzle. */
function readParams(search: URLSearchParams): Params | null {
  const seed = search.get("seed");
  if (seed === null || !/^\d+$/.test(seed)) return null;
  const pieces = Number(search.get("pieces") ?? 48);
  return {
    seed: normalizeSeed(Number(seed)),
    poster: posterOrDefault(search.get("poster") ?? undefined).slug,
    pieces: clampPieces(Number.isFinite(pieces) ? pieces : 48),
    knob: oneOf(KNOB_STYLES, search.get("knob"), "classic"),
    perEdge: search.get("perEdge") === "2" ? 2 : 1,
    cut: oneOf(CUT_STYLES, search.get("cut"), "grid"),
    rotation: search.get("rotation") === "1",
    ghost: search.get("ghost") !== "0",
    debug: search.get("debug") === "1",
  };
}

function clampPieces(n: number) {
  return Math.min(MAX_PIECES, Math.max(MIN_PIECES, Math.round(n)));
}

export function JigsawSandbox() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const params = useMemo(() => readParams(new URLSearchParams(search.toString())), [search]);

  const update = (patch: Partial<Params>) => {
    const defaults: Params = {
      seed: randomSeed(),
      poster: POSTERS[0]?.slug ?? "",
      pieces: 48,
      knob: "classic",
      perEdge: 1,
      cut: "grid",
      rotation: false,
      ghost: true,
      debug: false,
    };
    const next = { ...defaults, ...params, ...patch };
    const query = new URLSearchParams({
      seed: String(next.seed),
      poster: next.poster,
      pieces: String(next.pieces),
      knob: next.knob,
      perEdge: String(next.perEdge),
      cut: next.cut,
      rotation: next.rotation ? "1" : "0",
      ghost: next.ghost ? "1" : "0",
      debug: next.debug ? "1" : "0",
    });
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };

  // First visit: pick a seed and put it in the URL.
  const needsSeed = params === null;
  useEffect(() => {
    if (needsSeed) update({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsSeed]);

  if (!params) return <GameLoading />;
  return <SandboxView params={params} onChange={update} />;
}

function SandboxView({ params, onChange }: { params: Params; onChange: (patch: Partial<Params>) => void }) {
  const poster = posterOrDefault(params.poster);
  const built = useMemo(
    () =>
      buildPuzzle(params.seed, poster, {
        pieceCount: params.pieces,
        knobStyle: params.knob,
        knobsPerEdge: params.perEdge,
        cutStyle: params.cut,
        rotation: params.rotation,
      }),
    [params.seed, params.pieces, params.knob, params.perEdge, params.cut, params.rotation, poster],
  );

  return (
    <>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border bg-card p-3 text-sm">
        <Field label="Seed">
          {(id) => (
            <div className="flex gap-1">
              <CommitInput
                id={id}
                className="w-32"
                value={String(params.seed)}
                inputMode="numeric"
                onCommit={(v) => /^\d+$/.test(v) && onChange({ seed: normalizeSeed(Number(v)) })}
              />
              <Button variant="outline" onClick={() => onChange({ seed: randomSeed() })}>
                <Shuffle /> New seed
              </Button>
            </div>
          )}
        </Field>
        <Field label="Poster">
          {(id) => (
            <Select items={posterItems} value={poster.slug} onValueChange={(v) => v && onChange({ poster: v })}>
              <SelectTrigger id={id} className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {POSTERS.map((p) => (
                  <SelectItem key={p.slug} value={p.slug}>
                    {p.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label={`Pieces (${MIN_PIECES}–${MAX_PIECES})`}>
          {(id) => (
            <CommitInput
              id={id}
              className="w-24"
              type="number"
              min={MIN_PIECES}
              max={MAX_PIECES}
              value={String(params.pieces)}
              onCommit={(v) => v !== "" && onChange({ pieces: clampPieces(Number(v)) })}
            />
          )}
        </Field>
        <Field label="Knob shape">
          {(id) => (
            <Select items={knobItems} value={params.knob} onValueChange={(v) => v && onChange({ knob: v as Params["knob"] })}>
              <SelectTrigger id={id} className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KNOB_STYLES.map((k) => (
                  <SelectItem key={k} value={k}>
                    {KNOB_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label="Knobs per edge">
          {(id) => (
            <Select
              items={perEdgeItems}
              value={String(params.perEdge)}
              onValueChange={(v) => v && onChange({ perEdge: v === "2" ? 2 : 1 })}
            >
              <SelectTrigger id={id} className="w-32">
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
            <Select items={cutItems} value={params.cut} onValueChange={(v) => v && onChange({ cut: v as Params["cut"] })}>
              <SelectTrigger id={id} className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CUT_STYLES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {CUT_LABELS[c]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <Toggle label="Rotation" checked={params.rotation} onChange={(rotation) => onChange({ rotation })} />
        <Toggle label="Ghost image" checked={params.ghost} onChange={(ghost) => onChange({ ghost })} />
        <Toggle label="Debug" checked={params.debug} onChange={(debug) => onChange({ debug })} />
        {built.puzzle && (
          <p className="ml-auto text-muted-foreground tabular-nums">
            {built.puzzle.cols * built.puzzle.rows === built.puzzle.pieces.length
              ? `${built.puzzle.cols} × ${built.puzzle.rows} = ${built.puzzle.pieces.length} pieces`
              : `${built.puzzle.pieces.length} pieces (basket weave)`}
          </p>
        )}
      </div>

      <div className="min-h-0 flex-1">
        {built.puzzle ? (
          <JigsawBoard
            puzzle={built.puzzle}
            imageSrc={poster.file}
            ghostImage={params.ghost}
            debug={params.debug}
            onRestart={() => onChange({ seed: randomSeed() })}
          />
        ) : (
          <p className="p-6 text-destructive">{built.error}</p>
        )}
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children(id)}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex h-8 items-center gap-2">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  );
}

/** A text box that applies its value on Enter or blur, not on every keystroke. */
function CommitInput({
  value,
  onCommit,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: string;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState(value);
  // Follow outside changes (e.g. "New seed") without an effect.
  if (value !== shown) {
    setShown(value);
    setDraft(value);
  }
  const commit = () => {
    if (draft !== value) onCommit(draft.trim());
    setDraft(value);
  };
  return (
    <Input
      {...props}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
    />
  );
}
