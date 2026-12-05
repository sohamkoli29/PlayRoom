import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { prisma } from "@playroom/db";
import { requireUser } from "@/lib/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CreateRoomButton } from "@/components/room/create-room-button";
import { JoinRoomForm } from "@/components/room/join-room-form";

export const dynamic = "force-dynamic";

async function getEnabledGame(slug: string) {
  const game = await prisma.game.findUnique({ where: { slug } });
  return game?.enabled ? game : null;
}

export async function generateMetadata(props: PageProps<"/games/[slug]">): Promise<Metadata> {
  const game = await getEnabledGame((await props.params).slug);
  return { title: `${game?.name ?? "Game"} · PlayRoom` };
}

export default async function GamePage(props: PageProps<"/games/[slug]">) {
  const { slug } = await props.params;
  await requireUser(`/games/${slug}`);

  const game = await getEnabledGame(slug);
  if (!game) notFound();

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 px-6 py-12">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <Image
          src={game.thumbnail}
          alt=""
          width={200}
          height={120}
          className="aspect-[5/3] w-40 rounded-lg object-cover ring-1 ring-foreground/10"
        />
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-tight">{game.name}</h1>
          <p className="text-sm text-muted-foreground">
            {game.minPlayers}–{game.maxPlayers} players
          </p>
          {game.description && <p className="max-w-prose">{game.description}</p>}
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Create room</CardTitle>
            <CardDescription>
              You&apos;ll be the host and get a 6-character code to share with friends.
            </CardDescription>
          </CardHeader>
          <CardContent className="mt-auto">
            <CreateRoomButton gameSlug={game.slug} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Join with code</CardTitle>
            <CardDescription>Type or paste the code your host shared.</CardDescription>
          </CardHeader>
          <CardContent>
            <JoinRoomForm />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
