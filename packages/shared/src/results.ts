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

/**
 * Credits paid into User.totalPoints at game over, by finishing place. The in-game
 * score only decides the ranking; it is never added to totalPoints itself.
 */
export const CREDIT_REWARDS = { first: 100, second: 60, third: 40, played: 20 } as const;

/**
 * userId → credits for one finished game. Ties share the higher place; a score of
 * 0 earns nothing (no credits for idling); a solo game only pays `played`.
 */
export function creditsFor(scores: readonly Scored[]): Map<string, number> {
  const ranked = rankScores(scores);
  const solo = scores.length < 2;
  const byRank = [CREDIT_REWARDS.first, CREDIT_REWARDS.second, CREDIT_REWARDS.third];
  return new Map(
    ranked.map(({ userId, score, rank }) => {
      if (score <= 0) return [userId, 0];
      if (solo) return [userId, CREDIT_REWARDS.played];
      return [userId, byRank[rank - 1] ?? CREDIT_REWARDS.played];
    }),
  );
}
