import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { GameLoading } from "@/components/room/game-loading";
import { JigsawSandbox } from "./sandbox";

// Developer sandbox: signed-in only, never linked from the site navigation.
export const metadata: Metadata = {
  title: "Jigsaw sandbox · PlayRoom",
  robots: { index: false, follow: false },
};

export default async function JigsawSandboxPage() {
  await requireUser("/dev/jigsaw");
  return (
    <main className="flex h-[calc(100dvh-4rem)] flex-col gap-3 p-3">
      <Suspense fallback={<GameLoading />}>
        <JigsawSandbox />
      </Suspense>
    </main>
  );
}
