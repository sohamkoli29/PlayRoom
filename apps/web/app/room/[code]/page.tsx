import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { roomCodeSchema, type RoomInfo } from "@playroom/shared";
import { requireUser } from "@/lib/auth";
import { getRoomForMember, joinRoom } from "@/lib/rooms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CallProvider } from "@/components/call/call-provider";
import { JoinThisRoom } from "@/components/room/join-this-room";
import { Lobby } from "@/components/room/lobby";
import { PlayerList } from "@/components/room/player-list";
import { SettingsSummary } from "@/components/room/settings-summary";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/room/[code]">): Promise<Metadata> {
  const code = roomCodeSchema.safeParse((await props.params).code);
  return { title: `Room ${code.success ? code.data : ""} · PlayRoom` };
}

export default async function RoomPage(props: PageProps<"/room/[code]">) {
  const { code: rawCode } = await props.params;
  const user = await requireUser(`/room/${rawCode}`);

  const parsed = roomCodeSchema.safeParse(rawCode);
  if (!parsed.success) notFound();

  // Only the invite link (?join) joins automatically, and the param is always dropped
  // straight away, so a refresh (or one racing a Leave) never re-seats anyone.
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

  if (room.status === "FINISHED") return <FinishedRoom room={room} youId={user.id} />;
  // The call lives at this level, so it survives lobby → playing → results.
  return (
    <CallProvider code={room.code}>
      <Lobby initial={room} youId={user.id} />
    </CallProvider>
  );
}

/** A finished room needs no live connection: just show who played. */
function FinishedRoom({ room, youId }: { room: RoomInfo; youId: string }) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{room.game.name}</p>
          <h1 className="font-mono text-5xl font-bold tracking-[0.2em]">{room.code}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">Finished</Badge>
          <Button render={<Link href="/games" />} nativeButton={false}>
            Back to games
          </Button>
        </div>
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Players</CardTitle>
          </CardHeader>
          <CardContent>
            <PlayerList players={room.players} youId={youId} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Settings</CardTitle>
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
