import { z } from "zod";

// Badges awarded at game over (Milestone 9). The server decides them; clients
// only show them. Ties go to everyone tied, and a badge needs a count above 0.

export const BADGE_IDS = ["mvp", "edge-master", "speed-demon", "team-player", "finisher"] as const;
export const badgeIdSchema = z.enum(BADGE_IDS);
export type BadgeId = z.infer<typeof badgeIdSchema>;

export const BADGES: Record<BadgeId, { label: string; description: string }> = {
  mvp: { label: "MVP", description: "Highest score" },
  "edge-master": { label: "Edge Master", description: "Most edge and corner pieces placed" },
  "speed-demon": { label: "Speed Demon", description: "Longest streak" },
  "team-player": { label: "Team Player", description: "Most pieces joined off the board" },
  finisher: { label: "Finisher", description: "Placed the last piece" },
};
