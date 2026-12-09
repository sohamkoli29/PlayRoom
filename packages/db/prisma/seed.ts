import "./env.ts";
import { prisma } from "../src/client.ts";

// enabled: false rows show as "coming soon" cards in the catalogue.
const games = [
  {
    slug: "jigsaw",
    name: "Co-op Jigsaw",
    description:
      "Solve one jigsaw together on a shared board. Snap pieces into place to earn points, and finish as a team.",
    thumbnail: "/games/jigsaw.svg",
    minPlayers: 1,
    maxPlayers: 8,
    enabled: true,
  },
  {
    // Milestone 6 platform test game. Retired in Milestone 11: disabled (no new rooms) and
    // left out of the catalogue (games/catalog.ts HIDDEN_GAMES); its code stays.
    slug: "click-race",
    name: "Click Race (test)",
    description:
      "A 30-second tapping race to test rooms, video and scoring with friends. Every tap is a point, up to 15 a second.",
    thumbnail: "/games/click-race.svg",
    minPlayers: 1,
    maxPlayers: 8,
    enabled: false,
  },
  {
    slug: "draw-guess",
    name: "Draw & Guess",
    description: "Take turns sketching a secret word while everyone else races to guess it.",
    thumbnail: "/games/draw-guess.svg",
    minPlayers: 3,
    maxPlayers: 8,
    enabled: false,
  },
  {
    slug: "trivia",
    name: "Trivia Night",
    description: "Quick-fire quiz rounds. Answer fast for more points.",
    thumbnail: "/games/trivia.svg",
    minPlayers: 2,
    maxPlayers: 8,
    enabled: false,
  },
  {
    // Added by pnpm new-game. Set enabled: true only on your own dev database.
    slug: "missing-word",
    name: "Missing Word",
    description: "One or two sentences about Missing Word.",
    thumbnail: "/games/missing-word.svg",
    minPlayers: 1,
    maxPlayers: 8,
    enabled: true,
  },
  // pnpm new-game: games go above this line
];

async function main() {
  for (const game of games) {
    // Update too, so re-running the seed fixes names, limits and thumbnails.
    const { slug, ...data } = game;
    await prisma.game.upsert({ where: { slug }, update: data, create: game });
    console.log(`Seeded game: ${game.name} (${slug})${game.enabled ? "" : " [disabled]"}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
