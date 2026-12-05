"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Gamepad2 } from "lucide-react";
import { toast } from "sonner";
import { startBlockReason, type AckResponse, type RoomInfo } from "@playroom/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GameCallStrip, LobbyCall } from "@/components/call/call-panel";
import { useCall } from "@/components/call/call-provider";
import { JigsawSettingsPanel } from "@/games/jigsaw/settings-panel";
import { useRoomSocket } from "@/lib/socket";
import { useRoomStore } from "@/store/room-store";
import { ChatPanel } from "./chat-panel";
import { ConnectionBanner } from "./connection-banner";
import { LeaveRoomButton } from "./leave-room-button";
import { PlayerList, type PlayerListItem } from "./player-list";
import { FloatingReactions, ReactionBar } from "./reactions";
import { SettingsSummary } from "./settings-summary";
import { ShareButtons } from "./share-buttons";
import { StartButton } from "./start-button";

const STATUS_LABEL: Record<RoomInfo["status"], string> = {
  LOBBY: "In lobby",
  PLAYING: "Playing",
  FINISHED: "Finished",
};

type Props = {
  /** Room as Neon had it when the page rendered; live room:state replaces it. */
  initial: RoomInfo;
  youId: string;
};

export function Lobby({ initial, youId }: Props) {
  const { code, game } = initial;
  const actions = useRoomSocket(code, youId);
  const connection = useRoomStore((s) => s.connection);
  const error = useRoomStore((s) => s.error);
  const live = useRoomStore((s) => s.room);
  const call = useCall();

  if (connection === "left") {
    return (
      <RoomMessage title="You left this room" message="You left from another tab or window." />
    );
  }
  if (connection === "error") {
    return (
      <RoomMessage
        title="Can't open this room"
        message={error ?? "The game server refused the connection."}
        onRetry={actions.retry}
      />
    );
  }

  const connected = connection === "connected" && live !== null;
  const status = live?.status ?? initial.status;
  const hostId = live?.hostId ?? initial.hostId;
  const settings = live?.settings ?? initial.settings;
  const isHost = hostId === youId;
  const inLobby = status === "LOBBY";
  // Presence dots only while connected; otherwise they'd show stale "online" states.
  const players: PlayerListItem[] = live
    ? live.players.map((p) => ({
        ...p,
        isHost: p.id === hostId,
        online: connected ? p.online : undefined,
      }))
    : initial.players;
  const me = live?.players.find((p) => p.id === youId);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
      <FloatingReactions />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{game.name}</p>
          <h1 className="font-mono text-5xl font-bold tracking-[0.2em]">{code}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{STATUS_LABEL[status]}</Badge>
          <LeaveRoomButton
            onLeave={async () => {
              const result = await actions.leave();
              if (result.ok) call.leave();
              return result;
            }}
          />
        </div>
      </div>

      <ConnectionBanner connection={connection} />

      {status === "PLAYING" && (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          {/* Above the board on mobile, beside it on desktop. */}
          <Card className="min-w-0 flex-1 border-dashed lg:order-first">
            <CardContent className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
              <Gamepad2 className="size-10 text-muted-foreground" />
              <p className="text-lg font-medium">Game area — test game arrives in Milestone 6</p>
            </CardContent>
          </Card>
          <div className="order-first lg:order-last">
            <GameCallStrip />
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-6">
          {inLobby && <LobbyCall />}

          {inLobby && (
            <Card>
              <CardHeader>
                <CardTitle>Invite friends</CardTitle>
                <CardDescription>
                  Share the code or the invite link. Friends sign in with Google and join straight away.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ShareButtons code={code} />
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>
                  Players {players.length}/{game.maxPlayers}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <PlayerList players={players} youId={youId} />
                {inLobby &&
                  (isHost ? (
                    <StartButton
                      blockedReason={
                        connected
                          ? startBlockReason(live, game.minPlayers)
                          : "Connecting to the game server…"
                      }
                      onStart={actions.startGame}
                    />
                  ) : (
                    <div className="flex flex-col gap-2">
                      <ReadyButton
                        ready={me?.ready ?? false}
                        disabled={!connected}
                        onToggle={actions.setReady}
                      />
                      <p className="text-center text-sm text-muted-foreground">
                        The host starts the game when everyone is ready.
                      </p>
                    </div>
                  ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Settings</CardTitle>
                {!isHost && inLobby && (
                  <CardDescription>The host picks these. Changes show up here live.</CardDescription>
                )}
              </CardHeader>
              <CardContent>
                {isHost && inLobby && game.slug === "jigsaw" ? (
                  <JigsawSettingsPanel
                    settings={settings}
                    disabled={!connected}
                    onChange={(next) => void notify(actions.updateSettings(next))}
                  />
                ) : (
                  <SettingsSummary gameSlug={game.slug} settings={settings} />
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        <Card className="h-[32rem] lg:sticky lg:top-6">
          <CardHeader>
            <CardTitle>Chat</CardTitle>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
            <ChatPanel youId={youId} disabled={!connected} onSend={actions.sendChat} />
            <ReactionBar disabled={!connected} onReact={actions.react} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

async function notify(pending: Promise<AckResponse>) {
  const result = await pending;
  if (!result.ok) toast.error(result.error);
}

function ReadyButton({
  ready,
  disabled,
  onToggle,
}: {
  ready: boolean;
  disabled: boolean;
  onToggle: (ready: boolean) => Promise<AckResponse>;
}) {
  const [pending, setPending] = useState(false);
  async function toggle() {
    setPending(true);
    await notify(onToggle(!ready));
    setPending(false);
  }
  return (
    <Button
      size="lg"
      variant={ready ? "secondary" : "default"}
      className="w-full"
      aria-pressed={ready}
      disabled={disabled || pending}
      onClick={() => void toggle()}
    >
      {ready ? (
        <>
          <Check /> Ready (click to undo)
        </>
      ) : (
        "I'm ready"
      )}
    </Button>
  );
}

function RoomMessage({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-24 text-center">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="text-muted-foreground">{message}</p>
      <div className="flex gap-2">
        {onRetry && (
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        )}
        <Button render={<Link href="/games" />} nativeButton={false}>
          Back to games
        </Button>
      </div>
    </main>
  );
}
