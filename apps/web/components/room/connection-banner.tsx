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

export function ConnectionBanner({ connection }: { connection: ConnectionStatus }) {
  const message = MESSAGES[connection];
  if (!message) return null;
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm"
    >
      <LoaderCircle className="size-4 shrink-0 animate-spin" />
      <div>
        <p className="font-medium">{message.title}</p>
        <p className="text-muted-foreground">{message.detail}</p>
      </div>
    </div>
  );
}
