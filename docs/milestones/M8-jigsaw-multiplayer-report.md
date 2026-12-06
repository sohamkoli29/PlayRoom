# Milestone 8 report: Jigsaw multiplayer

## 1. What was built

- **One shared puzzle per room, run by the game server.** `JigsawGame` cuts the puzzle from a random seed and keeps every piece position, group and lock in memory. It decides every snap, join and placement from the drop coordinates. Browsers never send placements or scores.
- **Locks.** `piece:grab` locks the whole group to one player, or answers `piece:grab-denied`. A lock is released on drop, after 10 s without moves, and straight away when the player disconnects or leaves. Each player holds one group at a time.
- **Live drags.** Moves are checked against the lock, capped at 20 per second per player, and clamped to the play area. They go out to the other players as volatile `piece:moved` messages, at most one per player every 50 ms.
- **Drops**, checked in the doc's order:
  1. Near the right spot: the group snaps in and locks (`piece:placed` for each piece).
  2. Lined up with a true neighbour: the groups join and line up exactly (`piece:snapped`).
  3. Otherwise: a final `piece:moved`.
- **Game end.** Placing the last piece, or the time limit running out, ends the game: `game:over` with `placedBy[]`. `RoomPlayer.placed` is saved through the Milestone 6 game-over transaction. `points` is 0 everywhere until Milestone 9.
- **Late joins, refreshes and reconnects** get `jigsaw:state`, the full board.
- **One rules engine for everyone.** jigsaw-core has a new `Board` class: union-find groups, drop rules and snapshot/restore. The server, the multiplayer client and the `/dev/jigsaw` sandbox all use it.
- **Web.**
  - The board is rebuilt from the seed plus the server's snapshot.
  - Dragging is optimistic. A refused grab glides the piece back and shows a "Held by <name>" toast.
  - Other players' moves glide smoothly (about 100 ms).
  - Each player has one of 8 seat colours. A group someone holds gets an outline in their colour and a name tag.
  - The page shows a live progress counter, a players-and-placed panel and a "who placed what" feed. A countdown shows when there's a time limit.
  - The video strip starts collapsed, and chat is a drawer with an unread badge.
- **Lobby settings.** Piece count, ghost image and time limit now apply. Other knob shapes, 2 knobs per edge, other cut styles, rotation and uploads are greyed out with "Coming in Milestone 10", and the server refuses to start with them.
- **Server restart (your option 1).** If the game server restarts mid-game, the room goes back to the lobby when players reconnect, with the notice "The game server restarted, so the game in progress was lost". Nothing is snapshotted.

## 2. Files

**New**
- `packages/shared/src/posters.ts`: the poster manifest, moved from the web app
- `packages/shared/src/schemas/jigsaw-events.ts`: Zod schemas and types for every jigsaw event, plus the seat colours and limits
- `packages/jigsaw-core/src/board.ts`, `packages/jigsaw-core/test/board.test.ts`
- `apps/game-server/src/games/jigsaw/JigsawGame.ts`, `apps/game-server/src/games/jigsaw/locks.ts`
- `apps/game-server/test/jigsaw-game.test.ts`, `apps/game-server/vitest.config.ts`
- `apps/web/games/jigsaw/`: `use-jigsaw-sync.ts`, `animator.ts`, `overlays.tsx` (glow and held outlines), `sidebar.tsx`
- `apps/web/components/room/chat-drawer.tsx`
- `docs/milestones/M8-jigsaw-multiplayer-report.md` (this report)

**Changed**
- `packages/shared/src/`: `events.ts`, `index.ts`, `schemas/jigsaw.ts` (`jigsawUnsupportedReason`), `schemas/socket.ts` (`game:over` placedBy/reason, `room:state` notice)
- `packages/jigsaw-core/src/index.ts`
- `apps/game-server/src/games/GameModule.ts` (optional `onDisconnect`, `validateSettings`, broadcast options, endGame extras), `games/registry.ts`, `rooms/RoomManager.ts`, `rooms/room-db.ts` (`markLobby`)
- `apps/game-server/package.json` (jigsaw-core, vitest, `test` script), `tsconfig.json`
- `apps/web/games/jigsaw/`: `board.tsx`, `piece-node.tsx`, `board-hud.tsx`, `jigsaw-game.tsx`, `settings-panel.tsx`
- `apps/web/store/jigsaw-store.ts`
- `apps/web/lib/posters.ts`: now re-exports from shared
- `apps/web/components/room/lobby.tsx`, `results-screen.tsx`, `components/call/call-panel.tsx`
- `pnpm-lock.yaml`

## 3. Manual steps for you

- Run `corepack pnpm install` once, because the game server has new workspace and dev dependencies.
- No new accounts, env vars or database changes. `prisma db push` isn't needed: the schema is unchanged.
- For a real 2–3 person test, each Google account must be a test user on your OAuth consent screen. That's already the case for anyone who signed in before.

## 4. How to test it yourself (PowerShell)

1. Run `corepack pnpm test`, `corepack pnpm typecheck`, `corepack pnpm lint` and `corepack pnpm build`.
2. Run `corepack pnpm dev`.
3. Open http://localhost:3000 in Chrome, plus an Incognito window and a second browser, each signed in as a different Google test user.
4. Host: create a Co-op Jigsaw room and set 100 pieces. The others join by code and press "I'm ready". The host starts the game.
5. **Drags:** drag a piece in one window. The others see it glide, with your colour outline and name tag.
6. **Grab race:** hold a piece in window A, then try to drag it in window B. B gets "Held by A", and the piece glides back.
7. **Snaps, joins and placements:**
   - Drop a piece near its ghost spot. It locks and glows everywhere, and the counter and the feed update.
   - Join two neighbours off the board, then drag one of them in another window. Both move together.
8. **Refresh:** press F5 mid-game. The same board comes back.
9. **Forged events:** in DevTools on the room page, paste this (replace ABC123 with your room code):
   ```js
   const { io } = await import("https://esm.sh/socket.io-client@4");
   const { token } = await (await fetch("/api/socket-token", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: "ABC123" }) })).json();
   const s = io("http://localhost:4000", { auth: { token } });
   s.on("connect", async () => {
     await s.emitWithAck("room:join", { code: "ABC123" });
     console.log(await s.emitWithAck("piece:placed", { pieceId: 0, by: "me", points: 999 }));
     s.emit("piece:move", { pieceId: 0, x: 0, y: 0 });
   });
   ```
   Expect `{ ok: false, error: "Unknown game event" }`, and nothing moves on any screen. The move is ignored because you don't hold the lock.
10. **Server restart:** stop the game server mid-game (Ctrl+C in the dev terminal, then `corepack pnpm dev` again). When the tabs reconnect, the room is back in the lobby with the "server restarted" notice.
11. **Time limit:** set 10 min, start, and leave it running. The countdown turns red in the last minute, and at 0 the results screen shows "Time's up!".
12. **Finish:** complete a 12-piece game. The results screen shows "Puzzle complete!" and each player's placed count.
13. **Fast 4G:** DevTools → Network → Fast 4G on one window. Drags still look smooth to the others.
14. **Sandbox:** `/dev/jigsaw` still works single-player.

## 5. Suggested commit message

```text
feat(jigsaw): add server-authoritative multiplayer jigsaw with locks, live drags, snaps and placements
```

## 6. Differences from the doc or brief, and why

1. **No `Room.gameState` snapshots and no schema change.** This follows your decision (option 1) and hard rule 5 (no per-move DB writes), not the brief's 60 s snapshots or the doc's "Risks" row. On a restart the room returns to the lobby with a notice. Suggested doc fix: change that risk row to "the game is lost and the room returns to the lobby with a notice". This also drops the brief's test "killing and restarting the game server mid-game restores from the snapshot".
2. **The poster manifest moved to `packages/shared/src/posters.ts`**, so the game server knows the image sizes. `apps/web/lib/posters.ts` re-exports it, and the files stay in `public/posters/`.
3. **Extra events** not in the doc:
   - `piece:grab-denied { pieceId, heldBy }` (from the brief)
   - `jigsaw:state` (the full snapshot)
   - `piece:held { pieceId, by | null }`, so everyone can draw who holds what, including releases after 10 s idle or on a disconnect
   - `jigsaw:seats`, so a mid-game joiner's seat colour reaches everyone
4. **`jigsaw:init` carries the full snapshot**, the same shape as `jigsaw:state`. The doc's `{ seed, cols, rows, knobStyle, imageUrl, pieces[] }` is all there, plus the image size, piece count, timers, holds and seats. Late joiners get `jigsaw:state`, not `jigsaw:init`.
5. **`piece:snapped` gives (x, y) for the piece whose id is `groupId`.** Every other member sits at its true offset from it, so the payload stays small.
6. **`game:over` adds optional `placedBy[]` and `reason`** ("completed" or "time-up"). `room:state` adds `notice`.
7. **`GameModule` has two new optional hooks:**
   - `onDisconnect`: releases locks at once, not after the 60 s reconnect window.
   - `validateSettings`: Milestone 10 settings are refused before the game starts.
8. **Locks belong to groups, one per player.** A drop never joins a group someone else is holding.
9. **Play area:** drags are clamped to the scatter area plus two cells on each side.
10. **While a game runs, the lobby cards are hidden** and chat moves to a drawer. This applies to Click Race too. The video strip starts collapsed for the jigsaw only.
11. **Scores are 0 until Milestone 9**, so the results screen shows everyone tied first with 0 credits. Placed counts are shown and saved.
12. **Pre-existing and not fixed (outside M8):** React logs a hydration-mismatch warning on the lobby's camera/mic pre-join panel (Milestone 5). It doesn't affect play.

## Verification

**In the cloud copy (Linux, local PostgreSQL 16 instead of Neon, production builds)**
- `pnpm test` passes: 37 jigsaw-core and 13 game-server tests. `pnpm typecheck`, `pnpm lint` and `pnpm build` pass.
- Scripted 3-player socket test on a 100-piece puzzle (13 × 8 = 104 pieces): all 27 checks passed.
  - Same seed and grid everywhere.
  - Only the first grabber gets the lock, and the other player gets `piece:grab-denied`.
  - 40 moves arrive at the others at no more than one per 50 ms, and the mover gets none back.
  - A forged `piece:placed` is refused. Moves and drops without the lock are ignored.
  - A 100-move burst counts only 20 in a second.
  - Placement and join payloads are identical for all players.
  - A rejoin gets the exact board.
  - A disconnect releases the lock at once, and an idle lock goes after 10 s.
  - Finishing sends `game:over` with placedBy, and `RoomPlayer.placed` is saved (51/53/0).
  - Starting with peanut knobs is refused.
  - SIGTERM mid-game, then a restart: the room is in LOBBY with the notice, and the DB status is LOBBY.
- Headless Chrome, 3 signed-in players: all 20 checks passed.
  - Identical boards.
  - The watcher saw 29 in-between positions in 30 samples of a remote drag.
  - "Held by Ana Test" toast, and the piece stayed put.
  - Placement locked and the counter and feed updated on every screen.
  - Joins identical everywhere.
  - F5 restored the exact board.
  - With Fast 4G on one tab, the others still saw smooth steps.
  - The chat drawer and unread badge work, and the board stays playable with chat open.
  - Finishing showed "Puzzle complete!" results on all three.
  - `/dev/jigsaw` single-player snap and join still work.
- The time limit is covered by a unit test with fake timers: `game:over` "time-up" at exactly 10 min. It wasn't run for 10 real minutes.

**On your Windows machine (PowerShell, corepack pnpm):**
- `pnpm install` passed, and the lockfile is up to date.
- `pnpm test` passed: 37 + 13 tests.
- `pnpm typecheck`, `pnpm lint` and `pnpm build` all passed.
- With `next start` on port 3001, `/` returned 200 and `/dev/jigsaw` (signed out) redirected with 307 to `/login`.
- The production game server smoke test was skipped. Your own dev servers were already using ports 4000 and 3000, so they were left running. `/health` on your dev game server returned ok.
- `next start` logs Auth.js `UntrustedHost` on a host it doesn't know about. This predates M8: add `AUTH_TRUST_HOST=true` to `apps/web/.env.local` only if you want sign-in on a local production build. Vercel handles it automatically.

**Not tested:** real Google sign-ins, real Neon, real video, and the 10-minute limit in real time.
