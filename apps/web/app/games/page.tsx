import Image from "next/image";
import Link from "next/link";
import { prisma } from "@playroom/db";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

// Read the catalogue on each request, not at build time.
export const dynamic = "force-dynamic";

export default async function GamesPage() {
  if (!process.env.DATABASE_URL) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-12">
        <h1 className="mb-4 text-3xl font-bold tracking-tight">Games</h1>
        <p className="text-muted-foreground">
          Database not configured. Add <code>DATABASE_URL</code> to{" "}
          <code>apps/web/.env.local</code> and restart <code>pnpm dev</code>.
        </p>
      </main>
    );
  }

  const games = await prisma.game.findMany({
    where: { enabled: true },
    orderBy: { name: "asc" },
  });

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <div className="mb-8 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Games</h1>
        <Button variant="ghost" render={<Link href="/" />} nativeButton={false}>
          Home
        </Button>
      </div>

      {games.length === 0 ? (
        <p className="text-muted-foreground">
          No games yet. Run <code>pnpm db:seed</code> to add Co-op Jigsaw.
        </p>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((game) => (
            <li key={game.id}>
              <Card>
                <Image
                  src={game.thumbnail}
                  alt=""
                  width={400}
                  height={240}
                  className="aspect-[5/3] w-full object-cover"
                />
                <CardHeader>
                  <CardTitle>{game.name}</CardTitle>
                  <CardDescription>
                    {game.minPlayers}–{game.maxPlayers} players
                  </CardDescription>
                </CardHeader>
                <CardFooter>
                  {/* Create/join flow arrives in Milestone 3. */}
                  <Button className="w-full" disabled>
                    Play (coming soon)
                  </Button>
                </CardFooter>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
