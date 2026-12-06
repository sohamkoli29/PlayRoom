import { LoaderCircle } from "lucide-react";
import type { ConnectionStatus } from "@/store/room-store";

const MESSAGES: Partial<Record<ConnectionStatus, { title: string; detail: string }>> = {
  waking: {
    title: "Waking the game server…",
    detail: "It sleeps when nobody is playing. The first visit can take up to a minute.",
  },
  reconnecting: {
    title: "Reconnecting…",
    detail: "Lost the connection to the game server. Your seat is kept for 60 seconds.",
  },
};

/**
 * "Waking the game server…" and "Reconnecting…": one overlay style for both,
 * floating at the top so it never shifts the board or the lobby around.
 */
export function ConnectionBanner({ connection }: { connection: ConnectionStatus }) {
  const message = MESSAGES[connection];
  if (!message) return null;
  return <StatusOverlay title={message.title} detail={message.detail} />;
}

export function StatusOverlay({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4">
      <div
        role="status"
        className="pointer-events-auto flex max-w-md animate-in items-center gap-3 rounded-xl border border-amber-500/40 bg-background/95 px-4 py-3 text-sm shadow-lg backdrop-blur fade-in slide-in-from-top-2"
      >
        <LoaderCircle className="size-5 shrink-0 animate-spin text-amber-600" />
        <div>
          <p className="font-medium">{title}</p>
          {detail && <p className="text-muted-foreground">{detail}</p>}
        </div>
      </div>
    </div>
  );
}
