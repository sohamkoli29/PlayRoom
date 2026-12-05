import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";

export type PlayerListItem = {
  id: string;
  name: string;
  image: string | null;
  isHost: boolean;
  /** Live presence; undefined until the game server has sent room:state. */
  online?: boolean;
  ready?: boolean;
};

export function PlayerList({ players, youId }: { players: PlayerListItem[]; youId: string }) {
  return (
    <ul className="flex flex-col gap-3">
      {players.map((player) => (
        <li key={player.id} className="flex items-center gap-3">
          <span className="relative">
            <UserAvatar
              name={player.name}
              image={player.image}
              className={cn("size-9", player.online === false && "opacity-50")}
            />
            {player.online !== undefined && (
              <span
                className={cn(
                  "absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-background",
                  player.online ? "bg-emerald-500" : "bg-muted-foreground/50",
                )}
                aria-hidden
              />
            )}
          </span>
          <span className="min-w-0 flex-1 truncate font-medium">
            {player.name}
            {player.id === youId && <span className="text-muted-foreground"> (you)</span>}
            {player.online === false && (
              <span className="text-sm font-normal text-muted-foreground"> · offline</span>
            )}
          </span>
          {player.isHost ? (
            <Badge variant="secondary">Host</Badge>
          ) : (
            player.ready && (
              <Badge variant="outline" className="gap-1 text-emerald-600 dark:text-emerald-400">
                <Check className="size-3" /> Ready
              </Badge>
            )
          )}
        </li>
      ))}
    </ul>
  );
}
