# Milestone 4: Game server, live lobby and chat — report

## 1. What was built

- **Shared (`packages/shared`)**: Zod schemas for every platform socket payload (both directions) plus the socket-token claims, typed `ClientToServerEvents` / `ServerToClientEvents` maps used by both apps, the new `room:leave` event name, and `startBlockReason()`. The game server enforces the start rule, and the lobby uses the same function to explain a disabled Start button.
- **Game server (`apps/game-server`)**: Express + Socket.IO. CORS is limited to `CLIENT_ORIGIN`, and `GET /health` is there. `auth.ts` verifies the handshake JWT (HS256 via jose, issuer and audience checked, `exp` required) and rejects anything else. `RoomManager` keeps rooms in memory: it loads from Neon on the first join, rejects non-members and finished rooms, tracks online/offline across several tabs, ready flags, settings, status and host, and broadcasts `room:state` after every change. A player who disconnects keeps their seat for 60 s. A leave (or the timeout) deletes the seat, hands host to the earliest-joined remaining player and emits `player:left`. An empty room is marked FINISHED after 10 minutes unless someone rejoins. Handlers cover join, leave, ready, settings (host only, lobby only, `jigsawSettingsSchema`), start (host only, every online non-host ready, solo allowed, writes PLAYING to Neon), chat (1–300 chars trimmed, 5 per 5 s per user) and reactions (6 fixed emoji). `GameModule.ts` defines the interface only. SIGTERM and SIGINT close sockets cleanly.
- **Web (`apps/web`)**: `POST /api/socket-token` (session and seat required, 5-minute JWT). `lib/socket.ts` has `useRoomSocket(code)`, whose auth callback fetches a fresh token on every (re)connect, and it writes to a Zustand store (`store/room-store.ts`). The 5 s `router.refresh()` polling is gone. The live lobby has: presence dots, a host badge and ready ticks; the Ready toggle; the host's jigsaw settings panel (non-hosts see them read-only and live); a Start button with a tooltip explaining why it's disabled; chat with auto-scroll; floating emoji reactions; Leave (`room:leave`, then `/games`); the PLAYING placeholder; and the "Waking the game server…" (after 3 s) and "Reconnecting…" banners.
- **Root**: `pnpm dev` runs both apps (it already did). `.env.example` files and the README are updated.

## 2. Files created or changed

Created
- `packages/shared/src/schemas/socket.ts`, `socket-types.ts`, `lobby.ts`, `player.ts`
- `apps/game-server/src/env.ts`, `auth.ts`, `types.ts`, `lib/rate-limit.ts`
- `apps/game-server/src/rooms/RoomManager.ts`, `rooms/room-db.ts`
- `apps/game-server/src/handlers/platform.ts`, `games/GameModule.ts`
- `apps/game-server/turbo.json`
- `apps/web/app/api/socket-token/route.ts`, `lib/socket-token.ts`, `lib/socket.ts`, `store/room-store.ts`
- `apps/web/components/room/lobby.tsx`, `chat-panel.tsx`, `reactions.tsx`, `start-button.tsx`, `connection-banner.tsx`
- `apps/web/games/jigsaw/settings-panel.tsx`, `games/jigsaw/labels.ts`
- `apps/web/components/ui/select.tsx`, `switch.tsx`, `tooltip.tsx` (shadcn)
- `docs/milestones/M4-game-server-report.md`

Changed
- `packages/shared/src/events.ts` (`room:leave`), `index.ts`, `schemas/room.ts` (`RoomInfo.game.minPlayers`)
- `packages/db/src/client.ts` (transaction wait raised to 10 s, see deviation 7)
- `apps/game-server/src/index.ts`, `package.json` (socket.io, jose, cors, zod, workspace packages; `tsx` moved to dependencies; new `build`/`start` scripts), `.env.example`
- `apps/web/app/room/[code]/page.tsx` (renders the live `Lobby`; finished rooms get a static view)
- `apps/web/components/room/player-list.tsx`, `settings-summary.tsx`, `leave-room-button.tsx`
- `apps/web/lib/rooms.ts` (`checkMembership`, `playerName` moved to shared), `app/globals.css` (float-up keyframes), `package.json` (socket.io-client, zustand, jose), `.env.example`
- `README.md`, `pnpm-lock.yaml`

Deleted
- `apps/web/components/room/auto-refresh.tsx` (polling replaced by `room:state`)
- `apps/game-server/tsconfig.build.json` (see deviation 6)

## 3. Manual steps for you

None. Your `GAME_SERVER_SECRET` values match in both env files (I compared them without printing them), and `NEXT_PUBLIC_GAME_SERVER_URL` and `CLIENT_ORIGIN` are set. Stop any old `pnpm dev`, then run `pnpm install` and `pnpm dev`.

## 4. How to test it yourself

```powershell
pnpm dev
```

Use two browsers (or a normal and a private window) signed in as two different Google test users.

1. **Joins.** As user A, create a jigsaw room. Copy the invite link and open it as user B. B appears in A's list immediately with a green dot. No 5-second wait any more.
2. **Ready and settings.** As A (host), change Pieces, Knob shape and the switches. B's read-only settings update live. As B, click **I'm ready**. A sees a Ready tick, and A's Start button turns on. Before that, hovering it says "Waiting for … to get ready".
3. **Chat and reactions.** Send messages both ways. Try `<b>hi</b>`: it shows as plain text. Six quick messages: the sixth is refused with a toast. Click the emoji: they float up on both screens.
4. **Refresh.** Refresh B's tab. B gets the same seat back, and ready stays on.
5. **Close a tab.** Close B's tab. A sees B greyed out with "offline". After 60 seconds B disappears.
6. **Host transfer.** Rejoin as B with the invite link. As A, click **Leave**. A lands on /games and B becomes Host.
7. **Start.** As the host, click **Start game**. Both screens show "Game area — test game arrives in Milestone 6". In Neon, the room's status is `PLAYING`. Check with `pnpm db:studio` → Room.
8. **Cold start banner.** Stop the game server only (or open a room before it's up). After 3 s the lobby shows "Waking the game server…". When it comes back after a drop, you see "Reconnecting…" and then it rejoins.
9. **Empty room.** Leave as everyone. 10 minutes later the room is `FINISHED` in Neon.

**What I verified here:** `pnpm install`, `typecheck`, `lint` and `build` all pass, and `pnpm dev` starts both apps. I ran a production build against the real Neon database with throwaway users (all deleted afterwards). A Socket.IO script passed 57 of 57 checks:
- forged, missing, expired and `alg: none` tokens are rejected
- a validly signed token for a non-member can't join or chat
- the token route returns 401, 403, 400 and 404 where it should
- join with another room's code is refused
- live presence works with two tabs per user
- settings: host only, validated, live
- chat: trimmed and passed through verbatim; empty and 301-character messages are rejected; the rate limit is shared across tabs
- reactions: the fixed set only
- start: blocked until ready; host only; PLAYING plus settings written to Neon; settings locked afterwards
- the 60 s reconnect keeps the seat and the ready flag
- leave: host handover in memory and Neon, the leaver's other tab is told and disconnected
- timeout removal, then the empty room becomes FINISHED

For the script I shortened the timers (8 s and 12 s) with the optional `PLAYER_GRACE_MS` and `EMPTY_ROOM_CLOSE_MS` variables.

In the browser I ran two users side by side: one on localhost and one on 127.0.0.1. I checked presence dots, ready ticks, the Start button enabling, a live settings change, chat (HTML shows as text), floating reactions, refresh rejoining the seat, the Reconnecting and Waking banners, the PLAYING placeholder and the host handover on Leave.

**Not tested:** two real Google accounts, and SIGTERM. Windows can't send SIGTERM to a process, so I only reviewed that code path.

**Bug found and fixed while testing:** in the browser run, the first Neon write after a quiet minute failed with "Unable to start a transaction in the given time". Prisma waits only 2 s by default, and Neon was waking up. That write was the host handover after a Leave. The live room was fine, but Neon kept the old host and seat. Fix: the Prisma client now waits up to 10 s, and the game server retries a failed background write twice more. I re-ran the leave check against the fixed build: the handover was in Neon within about 0.8 s.

## 5. Suggested commit message

```
feat(game-server): add Socket.IO game server with JWT handshake, live lobby, chat and reactions
```

## 6. Differences from the doc (and notes on your brief)

1. **`room:leave` client event** (approved). Frees the seat at once instead of after the 60 s window.
2. **Every client event takes an acknowledgement** `{ ok: true } | { ok: false, error }`. The doc's table has no error channel; this is how "only the host can…" and "too fast" reach the UI as toasts.
3. **Small payload additions.** `room:state` also carries `code`, and players are `{ id, name, image, online, ready }` in join order. The `chat:message` broadcast adds `id` and `name`, so a message still shows its author after they leave. The `reaction` broadcast adds `id` and `userId`.
4. **More DB writes than the doc's four moments.** The game server writes on leave and timeout (delete the seat, update the host), on game start (status PLAYING plus the final settings, in one update), and when an empty room closes (FINISHED). All of these are things you asked for, and none is per move. Lobby settings and ready flags live only in memory until Start. If the game server restarts mid-lobby, settings go back to the last saved ones (the creation defaults) and everyone has to ready up again.
5. **Leaving or timing out during PLAYING deletes the seat**, as the brief says. For Milestone 9's scores we'll probably want to keep the seat (and score) of someone who drops mid-game. I'll raise it then.
6. **Game server has no JS build.** `start` runs the TypeScript with `tsx`, because the workspace packages ship `.ts` source and compiled `dist/` couldn't import them. `build` now type-checks only, `tsx` moved to dependencies, and `tsconfig.build.json` was removed. The Render start command will be `pnpm --filter @playroom/game-server start` (in the README; deploy is M6).
7. **Prisma transaction wait raised to 10 s** in `packages/db` (both apps), plus retries for the game server's background writes. See the bug above.
8. **Host handover counts offline players.** Per the brief, the earliest-joined *remaining* player becomes host even if they're offline. They stay host until their 60 s run out, then it moves on.
9. **Seats loaded from Neon start offline with the 60 s timer.** If the server restarts (or wakes) and someone never reconnects, their seat is freed like any other timeout.
10. **The REST leave route stays as a fallback.** The Leave button uses it only if the socket isn't connected. That route still finishes an empty room immediately; the 10-minute rule applies through the game server.
11. **No chat history.** Messages live only in connected browsers, so a refreshed tab starts with an empty chat. A short in-memory history is easy to add if you want it.
12. **Extras:** a reaction rate limit (10 per 5 s); `CLIENT_ORIGIN` accepts a comma-separated list (useful for Vercel plus localhost); optional `PLAYER_GRACE_MS` and `EMPTY_ROOM_CLOSE_MS` for testing; `RoomInfo.game.minPlayers` for the start rule.
13. **The doc's risk table** suggests snapshotting board state to Neon every 60 s and on SIGTERM. That conflicts with the no-per-move-writes rule, and nothing exists to snapshot yet, so SIGTERM only closes sockets. Let's decide before Milestone 8.
