import { describe, expect, it } from "vitest";
import { MISSING_WORD_LEVELS } from "@playroom/shared";
import { buildPuzzle, lineCells } from "../src/games/missing-word/grid.ts";

describe("Missing Word", () => {
  it("builds a full grid with every word for each level", () => {
    for (const level of ["easy", "medium", "hard"] as const) {
      const { size, words, blanks } = MISSING_WORD_LEVELS[level];
      for (let i = 0; i < 50; i++) {
        const p = buildPuzzle(level, size, words, blanks, Math.random);
        expect(p.grid).toHaveLength(size * size);
        expect(p.entries).toHaveLength(words);
      }
    }
  });

  it("only accepts straight lines", () => {
    expect(lineCells(0, 18, 8)).toEqual([0, 9, 18]);
    expect(lineCells(0, 10, 8)).toBeNull();
  });
});