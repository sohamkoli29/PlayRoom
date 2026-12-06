import type { FinalScoreEntry } from "./schemas/socket.ts";

type Scored = { userId: string; score: number };
export type RankedScore<T extends Scored = FinalScoreEntry> = T & { rank: number };

/** Highest score first; equal scores share a rank (1, 1, 3), ties keep their order. */
export function rankScores<T extends Scored>(scores: readonly T[]): RankedScore<T>[] {
  const sorted = [...scores].sort((a, b) => b.score - a.score);
  let rank = 0;
  return sorted.map((entry, index) => {
    if (index === 0 || entry.score !== sorted[index - 1]?.score) rank = index + 1;
    return { ...entry, rank };
  });
}
