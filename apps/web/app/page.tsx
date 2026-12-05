import Link from "next/link";
import { getSession } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { WarmGameServer } from "@/components/warm-game-server";

export default async function LandingPage() {
  const session = await getSession();

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-8 px-6 text-center">
      <WarmGameServer />
      <p className="rounded-full border px-3 py-1 text-sm text-muted-foreground">
        Free multiplayer games with friends
      </p>
      <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">PlayRoom</h1>
      <p className="max-w-xl text-lg text-muted-foreground">
        Pick a game, share a 6-character room code, and play together live with
        webcam and mic.
      </p>
      <Button
        size="lg"
        render={<Link href={session?.user ? "/games" : "/login"} />}
        nativeButton={false}
      >
        Get started
      </Button>
    </main>
  );
}
