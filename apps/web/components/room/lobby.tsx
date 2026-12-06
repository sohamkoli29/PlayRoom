"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Gamepad2 } from "lucide-react";
import { toast } from "sonner";
import {
  jigsawSettingsSchema,
  jigsawUnplayableReason,
  startBlockReason,
  type AckResponse,
  type RoomInfo,
} from "@playroom/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GameCallStrip, LobbyCall } from "@/components/call/call-panel";
import { useCall } from "@/components/call/call-provider";
import { GAME_RULES } from "@/games/catalog";
import { ImagePicker } from "@/games/jigsaw/image-picker";
import { JigsawSettingsPanel } from "@/games/jigsaw/settings-panel";
import { CutOverlayPreview } from "@/games/jigsaw/settings-previews";
import { GameView, hasGameView } from "@/games/registry";
import { useRoomSocket } from "@/lib/socket";
import { cn } from "@/lib/utils";
import { useRoomStore } from "@/store/room-store";
import { ChatDrawer } from "./chat-drawer";
import { ChatPanel } from "./chat-panel";
import { ConnectionBanner } from "./connection-banner";
import { LeaveRoomButton } from "./leave-room-button";
import { PlayerList, type PlayerListItem } from "./player-list";
import { FloatingReactions, ReactionBar } from "./reactions";
import { ResultsScreen } from "./results-screen";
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
  const results = live?.results ?? null;
  // Only a live room:state can say the game is running, so a stale page render
  // never mounts the game view before the socket is ready.
  const phase =
    live?.status === "PLAYING" ? "playing" : status === "LOBBY" && results ? "results" : "lobby";
  const inLobby = status === "LOBBY" && phase === "lobby";
  const leave = async () => {
    const result = await actions.leave();
    if (result.ok) call.leave();
    return result;
  };
  // Presence dots only while connected; otherwise they'd show stale "online" states.
  const players: PlayerListItem[] = live
    ? live.players.map((p) => ({
        ...p,
        isHost: p.id === hostId,
        online: connected ? p.online : undefined,
      }))
    : initial.players;
  const me = live?.players.find((p) => p.id === youId);
  const playing = phase === "playing";
  const notice = inLobby ? (live?.notice ?? null) : null;

  return (
    <main
      className={cn(
        "mx-auto flex flex-col gap-6 px-6",
        // The board gets the whole width while a game runs.
        playing ? "max-w-screen-2xl py-4" : "max-w-5xl py-10",
      )}
    >
      <FloatingReactions />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{game.name}</p>
          <h1 className="font-mono text-5xl font-bold tracking-[0.2em]">{code}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{STATUS_LABEL[status]}</Badge>
          {playing && (
            <ChatDrawer youId={youId} disabled={!connected} onSend={actions.sendChat} onReact={actions.react} />
          )}
          <LeaveRoomButton onLeave={leave} />
        </div>
      </div>

      <ConnectionBanner connection={connection} />
      {notice && (
        <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          {notice}
        </p>
      )}

      {phase !== "lobby" && live && (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          {/* Above the board on mobile, beside it on desktop. The call stays connected. */}
          <div className="min-w-0 flex-1 lg:order-first">
            {phase === "results" && results ? (
              <ResultsScreen
                results={results}
                youId={youId}
                isHost={isHost}
                presentIds={new Set(live.players.map((p) => p.id))}
                onPlayAgain={actions.playAgain}
                onLeave={leave}
              />
            ) : hasGameView(game.slug) ? (
              <GameView
                slug={game.slug}
                youId={youId}
                hostId={hostId}
                players={live.players}
                settings={settings}
                channel={actions.game}
              />
            ) : (
              <Card className="border-dashed">
                <CardContent className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
                  <Gamepad2 className="size-10 text-muted-foreground" />
                  <p className="text-lg font-medium">{game.name} isn&apos;t playable yet</p>
                </CardContent>
              </Card>
            )}
          </div>
          <div className="order-first lg:order-last">
            {/* The jigsaw needs the room: its video starts collapsed. */}
            <GameCallStrip defaultOpen={game.slug !== "jigsaw"} />
          </div>
        </div>
      )}

      {!playing && (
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
                            ? (startBlockReason(live, game.minPlayers) ?? unplayableReason(game.slug, settings))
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
                      code={code}
                      settings={settings}
                      disabled={!connected}
                      hostNotice={live?.hostNotice ?? null}
                      onChange={actions.updateSettings}
                    />
                  ) : game.slug === "jigsaw" ? (
                    <JigsawSettingsView code={code} settings={settings} />
                  ) : GAME_RULES[game.slug] ? (
                    <p className="text-sm text-muted-foreground">{GAME_RULES[game.slug]}</p>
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
      )}
    </main>
  );
}

/** Settings the game can't play yet (the game server refuses them too). */
function unplayableReason(slug: string, settings: Record<string, unknown>): string | null {
  if (slug !== "jigsaw") return null;
  const parsed = jigsawSettingsSchema.safeParse(settings);
  return parsed.success ? jigsawUnplayableReason(parsed.data) : "These settings aren't valid";
}

/** What players who aren't the host see: the chosen picture (live), its cut, and the settings. */
function JigsawSettingsView({ code, settings }: { code: string; settings: Record<string, unknown> }) {
  const parsed = jigsawSettingsSchema.safeParse(settings);
  if (!parsed.success) return <SettingsSummary gameSlug="jigsaw" settings={settings} />;
  return (
    <div className="flex flex-col gap-4">
      <ImagePicker code={code} image={parsed.data.image} editable={false} />
      <CutOverlayPreview settings={parsed.data} />
      <SettingsSummary gameSlug="jigsaw" settings={settings} />
    </div>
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
