import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { prisma } from "@playroom/db";
import { requireUser } from "@/lib/auth";
import { WarmGameServer } from "@/components/warm-game-server";
import { GAME_BADGES } from "@/games/catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = { title: "Games · PlayRoom" };

// Read the catalogue on each request, not at build time.
export const dynamic = "force-dynamic";

export default async function GamesPage() {
  await requireUser("/games");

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

  // Disabled games are shown as "coming soon" cards.
  const games = await prisma.game.findMany({ orderBy: [{ enabled: "desc" }, { name: "asc" }] });

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-12">
      <WarmGameServer />
      <h1 className="text-3xl font-bold tracking-tight">Games</h1>

      {games.length === 0 ? (
        <p className="text-muted-foreground">
          No games yet. Run <code>pnpm db:seed</code> to add Co-op Jigsaw.
        </p>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((game) => (
            <li key={game.id}>
              <Card className={game.enabled ? undefined : "opacity-60"}>
                <Image
                  src={game.thumbnail}
                  alt=""
                  width={400}
                  height={240}
                  className="aspect-[5/3] w-full object-cover"
                />
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    {game.name}
                    {!game.enabled && <Badge variant="secondary">Coming soon</Badge>}
                    {GAME_BADGES[game.slug] && (
                      <Badge variant="outline">{GAME_BADGES[game.slug]}</Badge>
                    )}
                  </CardTitle>
                  <CardDescription>
                    {game.minPlayers}–{game.maxPlayers} players
                  </CardDescription>
                </CardHeader>
                <CardFooter>
                  {game.enabled ? (
                    <Button
                      className="w-full"
                      render={<Link href={`/games/${game.slug}`} />}
                      nativeButton={false}
                    >
                      Play
                    </Button>
                  ) : (
                    <Button className="w-full" variant="secondary" disabled>
                      Coming soon
                    </Button>
                  )}
                </CardFooter>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
