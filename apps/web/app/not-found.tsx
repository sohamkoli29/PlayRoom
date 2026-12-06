import type { Metadata } from "next";
import Link from "next/link";
import { Puzzle } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found · PlayRoom" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <Puzzle className="size-12 text-muted-foreground" aria-hidden />
      <p className="font-mono text-sm font-semibold tracking-widest text-muted-foreground">404</p>
      <h1 className="text-3xl font-bold tracking-tight">This piece is missing</h1>
      <p className="text-muted-foreground">The page you were looking for doesn&apos;t exist, or it has moved.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button render={<Link href="/games" />} nativeButton={false}>
          Browse games
        </Button>
        <Button variant="outline" render={<Link href="/" />} nativeButton={false}>
          Home
        </Button>
      </div>
    </main>
  );
}
