import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { roomCodeSchema, type RoomInfo } from "@playroom/shared";
import { requireUser } from "@/lib/auth";
import { getRoomForMember, joinRoom } from "@/lib/rooms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AutoRefresh } from "@/components/room/auto-refresh";
import { JoinThisRoom } from "@/components/room/join-this-room";
import { LeaveRoomButton } from "@/components/room/leave-room-button";
import { PlayerList } from "@/components/room/player-list";
import { SettingsSummary } from "@/components/room/settings-summary";
import { ShareButtons } from "@/components/room/share-buttons";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/room/[code]">): Promise<Metadata> {
  const code = roomCodeSchema.safeParse((await props.params).code);
  return { title: `Room ${code.success ? code.data : ""} · PlayRoom` };
}

const STATUS_LABEL: Record<RoomInfo["status"], string> = {
  LOBBY: "In lobby",
  PLAYING: "Playing",
  FINISHED: "Finished",
};

export default async function RoomPage(props: PageProps<"/room/[code]">) {
  const { code: rawCode } = await props.params;
  const user = await requireUser(`/room/${rawCode}`);

  const parsed = roomCodeSchema.safeParse(rawCode);
  if (!parsed.success) notFound();

  // Only the invite link (?join) joins automatically, and the param is always dropped
  // straight away, so the 5-second refresh (or one racing a Leave) never re-seats anyone.
  const { join } = await props.searchParams;
  const room = await getRoomForMember(user.id, parsed.data);
  if (room === "missing") notFound();
  if (room !== "not_member" && join !== undefined) redirect(`/room/${parsed.data}`);
  if (room === "not_member") {
    if (join === undefined) return <NotMember code={parsed.data} />;
    const joined = await joinRoom(user.id, parsed.data);
    if (!joined.ok) return <RoomProblem title="Can't join this room" message={joined.error} />;
    redirect(`/room/${parsed.data}`);
  }

  const finished = room.status === "FINISHED";
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-12">
      {!finished && <AutoRefresh />}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{room.game.name}</p>
          <h1 className="font-mono text-5xl font-bold tracking-[0.2em]">{room.code}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={finished ? "outline" : "secondary"}>{STATUS_LABEL[room.status]}</Badge>
          <LeaveRoomButton code={room.code} />
        </div>
      </div>

      {!finished && (
        <Card>
          <CardHeader>
            <CardTitle>Invite friends</CardTitle>
            <CardDescription>
              Share the code or the invite link. Friends sign in with Google and join straight away.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ShareButtons code={room.code} />
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              Players {room.players.length}/{room.game.maxPlayers}
            </CardTitle>
            <CardDescription>Updates every few seconds.</CardDescription>
          </CardHeader>
          <CardContent>
            <PlayerList players={room.players} youId={user.id} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Settings</CardTitle>
            <CardDescription>The host can change these once the live lobby arrives.</CardDescription>
          </CardHeader>
          <CardContent>
            <SettingsSummary gameSlug={room.game.slug} settings={room.settings} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

function NotMember({ code }: { code: string }) {
  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-24 text-center">
      <h1 className="font-mono text-4xl font-bold tracking-[0.2em]">{code}</h1>
      <p className="text-muted-foreground">You&apos;re not in this room.</p>
      <JoinThisRoom code={code} />
    </main>
  );
}

function RoomProblem({ title, message }: { title: string; message: string }) {
  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-24 text-center">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="text-muted-foreground">{message}</p>
      <Button render={<Link href="/games" />} nativeButton={false}>
        Back to games
      </Button>
    </main>
  );
}
