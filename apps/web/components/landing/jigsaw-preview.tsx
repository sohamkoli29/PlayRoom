import { generatePuzzle, piecePath, toSvgPath } from "@playroom/jigsaw-core";
import { posterOrDefault } from "@playroom/shared";

/** Pieces drawn off to the side as if someone is about to place them: [piece id, dx, dy, degrees]. */
const LOOSE: readonly [number, number, number, number][] = [
  [3, 190, -70, 9],
  [6, -150, 190, -12],
  [10, 120, 180, 6],
];

/**
 * The landing page's jigsaw: the default poster cut by the real puzzle generator
 * (the same code the game uses), most pieces in place and a few still loose.
 * Pure SVG from the server, with the 400 px poster thumbnail, so it costs almost nothing.
 */
export function JigsawPreview() {
  const poster = posterOrDefault(undefined);
  const puzzle = generatePuzzle({
    seed: 2026,
    imageWidth: poster.width,
    imageHeight: poster.height,
    pieceCount: 12,
    knobStyle: "classic",
  });
  const pad = Math.max(puzzle.width, puzzle.height) * 0.14;
  const loose = new Map(LOOSE.map(([id, dx, dy, deg]) => [id, { dx, dy, deg }]));

  return (
    <svg
      viewBox={`${-pad} ${-pad} ${puzzle.width + 2 * pad} ${puzzle.height + 2 * pad}`}
      className="h-auto w-full drop-shadow-xl"
      role="img"
      aria-label={`A ${puzzle.pieces.length}-piece jigsaw of the ${poster.title} poster, almost finished`}
    >
      <defs>
        {puzzle.pieces.map((piece) => (
          <clipPath key={piece.id} id={`lp-${piece.id}`}>
            <path d={toSvgPath(piecePath(piece), 1)} />
          </clipPath>
        ))}
      </defs>
      {/* Where the loose pieces belong. */}
      <rect width={puzzle.width} height={puzzle.height} rx={12} className="fill-muted" />
      {puzzle.pieces.map((piece) => {
        const move = loose.get(piece.id);
        const d = toSvgPath(piecePath(piece), 1);
        const cx = piece.width / 2;
        const cy = piece.height / 2;
        const transform = move
          ? `translate(${piece.x + move.dx} ${piece.y + move.dy}) rotate(${move.deg} ${cx} ${cy})`
          : `translate(${piece.x} ${piece.y})`;
        return (
          <g key={piece.id} transform={transform} className={move ? "landing-loose" : undefined}>
            <image
              href={poster.thumb}
              x={-piece.x}
              y={-piece.y}
              width={puzzle.width}
              height={puzzle.height}
              preserveAspectRatio="none"
              clipPath={`url(#lp-${piece.id})`}
            />
            <path
              d={d}
              fill="none"
              stroke="white"
              strokeOpacity={move ? 0.9 : 0.55}
              strokeWidth={move ? 6 : 3}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      })}
    </svg>
  );
}
