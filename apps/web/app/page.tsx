import Link from "next/link";
import { Gamepad2, LogIn, Share2, Video } from "lucide-react";
import { getSession } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { JigsawPreview } from "@/components/landing/jigsaw-preview";
import { WarmGameServer } from "@/components/warm-game-server";

const STEPS = [
  {
    icon: LogIn,
    title: "Sign in with Google",
    text: "One click, no passwords. Your points and badges follow you from game to game.",
  },
  {
    icon: Share2,
    title: "Pick a game, share the code",
    text: "Create a room and send friends its 6-character code or invite link.",
  },
  {
    icon: Video,
    title: "Play together, live",
    text: "Talk and see each other on camera while you solve the same puzzle in real time.",
  },
] as const;

export default async function LandingPage() {
  const session = await getSession();
  const start = session?.user ? "/games" : "/login";

  return (
    <main className="flex flex-col">
      <WarmGameServer />

      <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-6 pt-12 pb-16 sm:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <div className="flex flex-col items-center gap-6 text-center lg:items-start lg:text-left">
          <p className="rounded-full border px-3 py-1 text-sm text-muted-foreground">
            Free multiplayer games with friends
          </p>
          <h1 className="text-5xl font-bold tracking-tight text-balance sm:text-6xl">
            Play together, <span className="text-amber-600">face to face</span>
          </h1>
          <p className="max-w-xl text-lg text-pretty text-muted-foreground">
            PlayRoom is a free games night in your browser. Pick a game, share a room code, and solve a co-op jigsaw
            together with webcam and mic.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button size="lg" className="h-11 px-5 text-base" render={<Link href={start} />} nativeButton={false}>
              <Gamepad2 /> Get started
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-11 px-5 text-base"
              render={<a href="#how-it-works" />}
              nativeButton={false}
            >
              How it works
            </Button>
          </div>
        </div>
        <div className="mx-auto w-full max-w-xl">
          <JigsawPreview />
        </div>
      </section>

      <section id="how-it-works" aria-labelledby="how-title" className="border-t bg-muted/40">
        <div className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-16">
          <h2 id="how-title" className="text-center text-3xl font-bold tracking-tight">
            How it works
          </h2>
          <ol className="grid gap-6 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex flex-col gap-3 rounded-xl border bg-background p-6 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <step.icon className="size-5" aria-hidden />
                  </span>
                  <span className="font-mono text-sm text-muted-foreground">Step {i + 1}</span>
                </div>
                <h3 className="text-lg font-semibold">{step.title}</h3>
                <p className="text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto flex max-w-3xl flex-col items-center gap-5 px-6 py-16 text-center">
        <h2 className="text-3xl font-bold tracking-tight">Ready for a games night?</h2>
        <p className="text-muted-foreground">
          It&apos;s free, it runs in the browser, and nobody has to install anything.
        </p>
        <Button size="lg" className="h-11 px-5 text-base" render={<Link href={start} />} nativeButton={false}>
          Get started
        </Button>
      </section>

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        PlayRoom · made for friends · free forever
      </footer>
    </main>
  );
}
