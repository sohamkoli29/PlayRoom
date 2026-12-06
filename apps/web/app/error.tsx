"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** The 500 page: anything a page throws while rendering lands here. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // The message and digest only; never the whole error object.
    console.error(`Page error: ${error.message}${error.digest ? ` (${error.digest})` : ""}`);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <TriangleAlert className="size-12 text-destructive" aria-hidden />
      <p className="font-mono text-sm font-semibold tracking-widest text-muted-foreground">500</p>
      <h1 className="text-3xl font-bold tracking-tight">Something went wrong</h1>
      <p className="text-muted-foreground">
        That&apos;s on us, not you. Try again; if it keeps happening, wait a minute: the servers may be waking up.
      </p>
      {error.digest && <p className="font-mono text-xs text-muted-foreground">Error code: {error.digest}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={reset}>Try again</Button>
        <Button variant="outline" render={<Link href="/games" />} nativeButton={false}>
          Back to games
        </Button>
      </div>
    </main>
  );
}
