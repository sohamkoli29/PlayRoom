import "./env.ts";
import { prisma } from "../src/client.ts";

async function main() {
  const jigsaw = await prisma.game.upsert({
    where: { slug: "jigsaw" },
    update: {},
    create: {
      slug: "jigsaw",
      name: "Co-op Jigsaw",
      thumbnail: "/games/jigsaw.svg",
      minPlayers: 1,
      maxPlayers: 8,
      enabled: true,
    },
  });
  console.log(`Seeded game: ${jigsaw.name} (${jigsaw.slug})`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
