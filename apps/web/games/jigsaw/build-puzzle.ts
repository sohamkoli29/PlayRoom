import { generatePuzzle, type Puzzle } from "@playroom/jigsaw-core";
import type { JigsawSettings } from "@playroom/shared";
import type { Poster } from "@/lib/posters";

export type BuildResult = { puzzle: Puzzle; error: null } | { puzzle: null; error: string };

/** Generates the puzzle for a poster, turning "not built yet" settings into a message. */
export function buildPuzzle(
  seed: number,
  poster: Poster,
  settings: Pick<JigsawSettings, "pieceCount" | "knobStyle" | "knobsPerEdge" | "cutStyle">,
): BuildResult {
  try {
    const puzzle = generatePuzzle({
      seed,
      imageWidth: poster.width,
      imageHeight: poster.height,
      ...settings,
    });
    return { puzzle, error: null };
  } catch (error) {
    return { puzzle: null, error: error instanceof Error ? error.message : "Couldn't cut this puzzle" };
  }
}
