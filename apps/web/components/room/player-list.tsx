import type { RoomPlayerInfo } from "@playroom/shared";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/user-avatar";

export function PlayerList({ players, youId }: { players: RoomPlayerInfo[]; youId: string }) {
  return (
    <ul className="flex flex-col gap-3">
      {players.map((player) => (
        <li key={player.id} className="flex items-center gap-3">
          <UserAvatar name={player.name} image={player.image} className="size-9" />
          <span className="min-w-0 flex-1 truncate font-medium">
            {player.name}
            {player.id === youId && <span className="text-muted-foreground"> (you)</span>}
          </span>
          {player.isHost && <Badge variant="secondary">Host</Badge>}
        </li>
      ))}
    </ul>
  );
}
