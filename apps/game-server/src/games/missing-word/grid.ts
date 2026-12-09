import { WORD_BANK } from "./words.ts";

const DIRS = {
  easy: [[0, 1], [1, 0]],
  medium: [[0, 1], [1, 0], [1, 1], [-1, 1]],
  hard: [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]],
} as const;

type Level = keyof typeof DIRS;

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function buildPuzzle(level: Level, size: number, count: number, blanks: number, random: () => number) {
  const [category, bank] = shuffle(Object.entries(WORD_BANK), random)[0]!;
  const letters: string[] = Array(size * size).fill("");
  const words: string[] = [];

  for (const word of shuffle(bank, random).filter((w) => w.length <= size)) {
    if (words.length === count) break;
    const spots = shuffle(
      letters.flatMap((_, start) => DIRS[level].map((dir) => ({ start, dir }))),
      random,
    );
    for (const { start, dir } of spots) {
      const cells = [...word].map((_, i) => {
        const r = Math.floor(start / size) + dir[0] * i;
        const c = (start % size) + dir[1] * i;
        return r >= 0 && r < size && c >= 0 && c < size ? r * size + c : -1;
      });
      if (cells.some((cell, i) => cell < 0 || (letters[cell] !== "" && letters[cell] !== word[i]))) continue;
      cells.forEach((cell, i) => (letters[cell] = word[i]!));
      words.push(word);
      break;
    }
  }

  const grid = letters.map((l) => l || String.fromCharCode(65 + Math.floor(random() * 26))).join("");
  const entries = words.map((word) => {
    const hidden = new Set(shuffle([...word].map((_, i) => i), random).slice(0, blanks));
    return { word, hint: [...word].map((l, i) => (hidden.has(i) ? "_" : l)).join("") };
  });
  return { category, grid, entries };
}

/** Cell indexes on the straight line from a to b, or null if they aren't aligned. */
export function lineCells(a: number, b: number, size: number): number[] | null {
  if (a >= size * size || b >= size * size) return null;
  const dr = Math.floor(b / size) - Math.floor(a / size);
  const dc = (b % size) - (a % size);
  if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return null;
  const steps = Math.max(Math.abs(dr), Math.abs(dc));
  const step = Math.sign(dr) * size + Math.sign(dc);
  return Array.from({ length: steps + 1 }, (_, i) => a + step * i);
}