import { generatePuzzle, type Puzzle } from "@playroom/jigsaw-core";
import type { JigsawSettings } from "@playroom/shared";

export type BuildResult = { puzzle: Puzzle; error: null } | { puzzle: null; error: string };

/** Generates the puzzle for an image size, turning a generator error into a message. */
export function buildPuzzle(
  seed: number,
  image: { width: number; height: number },
  settings: Pick<JigsawSettings, "pieceCount" | "knobStyle" | "knobsPerEdge" | "cutStyle" | "rotation">,
): BuildResult {
  try {
    const puzzle = generatePuzzle({
      seed,
      imageWidth: image.width,
      imageHeight: image.height,
      ...settings,
    });
    return { puzzle, error: null };
  } catch (error) {
    return { puzzle: null, error: error instanceof Error ? error.message : "Couldn't cut this puzzle" };
  }
}
