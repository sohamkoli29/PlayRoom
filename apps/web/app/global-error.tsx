"use client";

import "./globals.css";

/** Last-resort 500 page for errors in the root layout itself (no header, no toasts). */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh items-center justify-center bg-background p-6 font-sans text-foreground">
        <main className="flex max-w-md flex-col items-center gap-4 text-center">
          <p className="font-mono text-sm font-semibold tracking-widest text-muted-foreground">500</p>
          <h1 className="text-3xl font-bold tracking-tight">PlayRoom hit a snag</h1>
          <p className="text-muted-foreground">Something broke while loading the site. Please try again.</p>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
