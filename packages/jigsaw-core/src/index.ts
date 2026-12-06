// Seeded piece and edge generator, shared by the web app and game server.
// Pure TypeScript: no DOM, no React, no Node APIs.
export * from "./types.ts";
export { createRng, normalizeSeed, randomSeed, type Rng } from "./rng.ts";
export { gridFor, MIN_PIECES, MAX_PIECES, type Grid } from "./grid.ts";
export { generatePuzzle } from "./generate.ts";
export { scatterPieces, SCATTER_GAP } from "./scatter.ts";
export { piecePath, tracePath, toSvgPath, type PathSink } from "./path.ts";
export {
  isNearCorrect,
  findJoinableNeighbours,
  snapToleranceFor,
  DEFAULT_SNAP_TOLERANCE,
  type Join,
  type Positions,
} from "./snap.ts";
export { Board, type BoardPiece, type DropOutcome, type RotatePivot } from "./board.ts";
export { ROTATIONS, rotateVector, rotatedBounds, rotatedOffset, rotationDegrees, toRotation } from "./rotation.ts";
export { SUPPORTED_KNOB_STYLES, drawEdgeLocal, knobSlots } from "./edges/registry.ts";
export { CORNER_JITTER } from "./cuts.ts";
export { samplePieceSvg, puzzleOutlineSvg, type SvgShape } from "./preview.ts";
export { NotYetSupportedError } from "./errors.ts";
