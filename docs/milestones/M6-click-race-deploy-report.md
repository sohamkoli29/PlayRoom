# Milestone 6 report: Click Race test game + deploy readiness

## 1. What was built

- **Click Race (test)**, a second game plugged in through the `GameModule` interface. It has a 30-second round where every tap is +1. The server counts the taps, ignores anything over 15 a second per player, and broadcasts scores at most 10 times a second. When time runs out it emits `game:over { scores[], durationSec }`.
- **Game plug-in path**: a server registry (slug → module factory) and a client registry (slug → lazy-loaded view). `RoomManager` creates the module on `game:start` and sends every non-platform event to it. Platform files contain no Click Race code.
- **Shared results screen**: ranked players with avatars, medals, scores and a "Left" tag for leavers. The host gets **Play again** and everyone gets **Leave**. The call stays connected from lobby to playing to results and back.
- **Game-over persistence** in one transaction: `RoomPlayer.score` (+placed) gets the in-game score, `User.totalPoints` gets **credits** by finishing place, and the room goes back to `LOBBY`.
- **Credits (added after review):** 1st 100, 2nd 60, 3rd 40, everyone else who scored 20. Ties share the higher place, a score of 0 earns nothing, and a solo game pays 20. The rule is `creditsFor` in `packages/shared/src/results.ts`, so every game uses it. The results screen shows "+N credits" per player, and the profile labels the stat "Total points (credits)".
- **Deploy readiness**:
  - Game server bundles to `dist/` with tsup and starts with `node dist/index.js`. `/health` returns `{ ok, uptime }`.
  - `prisma generate` runs in `postinstall` and in the turbo build.
  - Node is pinned to 22.x.
  - Keep-warm ping runs on `/` and `/games`.
  - Added `render.yaml` and `DEPLOY.md`.

## 2. Files

**New**

- `apps/game-server/src/games/registry.ts`
- `apps/game-server/src/games/click-race/ClickRaceGame.ts`
- `apps/game-server/tsup.config.ts`
- `apps/web/games/registry.ts`, `apps/web/games/catalog.ts`, `apps/web/games/types.ts`
- `apps/web/games/click-race/click-race-game.tsx`
- `apps/web/components/room/results-screen.tsx`, `apps/web/components/room/game-loading.tsx`
- `apps/web/components/warm-game-server.tsx`
- `apps/web/public/games/click-race.svg`
- `packages/shared/src/schemas/click-race.ts`, `packages/shared/src/results.ts`
- `render.yaml`, `DEPLOY.md`
- `docs/milestones/M6-click-race-deploy-report.md` (this file)

**Changed**

- `apps/game-server/src/games/GameModule.ts`: adds `dispose()` and `GameModuleFactory`
- `apps/game-server/src/rooms/RoomManager.ts`: start → module, event routing, `finishGame`, `playAgain`, `syncGame`, mid-game leavers
- `apps/game-server/src/rooms/room-db.ts`: `saveGameResults`, `setHost`, `markFinished(leavers)`
- `apps/game-server/src/handlers/platform.ts`: `game:again`, `game:sync`, `onAny` routing to the game
- `apps/game-server/src/index.ts`: `/health` shape
- `apps/game-server/package.json`: tsup build, `node dist/index.js`, engines; `@prisma/client`, `@prisma/adapter-pg` and `pg` added as runtime deps; tsx moved to devDeps
- `apps/game-server/turbo.json`, `apps/game-server/.env.example`
- `apps/web/components/room/lobby.tsx`: game, results and lobby phases; rules text for games without settings
- `apps/web/lib/socket.ts`: game channel, `playAgain`
- `apps/web/app/games/page.tsx`: Test badge, keep-warm
- `apps/web/app/page.tsx`: keep-warm
- `apps/web/package.json`: engines
- `packages/shared/src/events.ts`, `socket-types.ts`, `schemas/socket.ts`, `schemas/room.ts`, `index.ts`
- `packages/db/package.json`: `postinstall: prisma generate`
- `packages/db/prisma/seed.ts`: click-race row
- `package.json`: engines 22.x
- `pnpm-lock.yaml`, `README.md`

## 3. Manual steps for you

- Nothing is needed to test locally. I already ran `pnpm db:seed`, which added the Click Race row to Neon.
- To deploy, follow `DEPLOY.md`. You'll need Render and Vercel accounts and new production secrets. Add the Vercel origin and redirect URI to your Google OAuth client.
- Heads-up: my tests added points to your two test accounts (P1 = 905, P2 = 320) and created three test rooms. Leave them, or reset `totalPoints` in Prisma Studio (`pnpm db:studio`).

## 4. How to test it yourself

1. In two terminals:

   ```powershell
   pnpm build
   ```

   ```powershell
   cd apps/game-server; node dist/index.js
   ```

   ```powershell
   cd apps/web; pnpm start
   ```

   Or use `pnpm dev` for watch mode.
2. Browser A (your account): `/games` → **Click Race (test)** has a **Test** badge → **Play** → **Create room** → **Join call**.
3. Browser B (second account, e.g. a private window): open the invite link → **Join call** → **I'm ready**.
4. A: **Start game**. Both tap: the countdown and score bars update live, and video stays on.
5. After 30 s: **Results** shows the ranks on both screens. B sees "Waiting for the host…".
6. A: **Play again** → both return to the lobby with the call still connected.
7. `/profile` shows total points up by your round score.
8. Spam check: hold Enter on the TAP button, or auto-click fast. Your score can't go above 15 a second (450 max per round).

## 5. Suggested commit message

```text
feat(games): add Click Race test game, rank-based credits, shared results screen and deploy setup
```

## 6. Differences from the doc, and why

1. **Room returns to LOBBY after a game** (approved). `FINISHED` is only for closed rooms.
2. **New platform events**: `game:again` (host's Play again) and `game:sync` (a game view that just mounted asks for full state, so it never misses the first update). `room:state` gained `results` (last game's results, until Play again). Each `game:over` score entry also carries `name` and `image`, so leavers still show on the results screen.
3. **GameModule** gained `dispose()` (stops timers). The registry maps slug → factory, giving one module instance per game played.
4. **Leaving mid-game** (the open issue from M4): the seat row is now kept until game over. The leaver's score is saved to `RoomPlayer.score` and `totalPoints`, and then the seat is deleted in the same transaction. Side effect: that room doesn't count in the leaver's "Games played".
5. **totalPoints holds rank-based credits, not raw scores** (you approved this on 5 Dec). The doc says final scores are added to totalPoints; now the in-game score only decides the ranking. Jigsaw piece points (+10/+5 etc.) will be in-game score, and credits will come from the jigsaw ranking.
6. **`RoomPlayer.score` accumulates** across Play again rounds in the same room (room total). `totalPoints` gets each round's score.
7. **Test badge** comes from `apps/web/games/catalog.ts`, not a DB column, to avoid a schema change.
8. **Render root directory is the repo root**, not `apps/game-server` as the doc says. The build needs the pnpm workspace and `packages/*`. A build filter limits redeploys to server-related paths.
9. **Node pinned to 22.x** (the doc says 20+). Node 20 is end-of-life, and both hosts support 22.
10. **Game server runs compiled JS in production** (tsup bundle), replacing the M4 tsx runtime, as this brief asked.
11. Still open from M1: the doc's "snapshot board state to Neon every 60 s" conflicts with the no-per-move-writes rule. It's not relevant to Click Race; decide before M8.

## Verification

- Credits: `creditsFor` checked for 4 players (100/60/40/20), a tie for 1st (100/100/40), an idler (0), solo play (20) and 5th place (20). In a production-mode round, P1 scored 272 and got +100, P2 scored 146 and got +60, and Neon totalPoints rose by exactly those amounts.

- `pnpm install`, `pnpm typecheck`, `pnpm lint` and `pnpm build` all pass.
- The web build also passes with an unreachable `DATABASE_URL`, so there is no build-time DB access.
- Production mode locally (`next start` + `node dist/index.js`, real Neon), scripted socket test with two accounts:
  - Spamming 50 clicks/s gave exactly 450 in 30 s. 15/s is enforced.
  - Peak broadcast rate was 10 per second.
  - `game:over` came after 30 s with the correct scores.
  - Neon `totalPoints` and `RoomPlayer.score` updated, and the room went back to `LOBBY`.
  - Play again cleared the results. A non-host Play again was refused.
  - A player who left mid-round had their score saved and their seat freed.
- UI test in the browser pane with two accounts:
  - The Test badge shows.
  - Countdown, score bars and keyboard taps work.
  - Results ranks are correct, and the non-host sees the waiting text.
  - Play again returns both players to the lobby.
  - The call stayed connected through all phases.
  - `/profile` points went up.
  - The keep-warm `/health` request fired.
- **Not tested here:**
  - Real camera and mic: the browser pane blocks devices, so the call was checked with a participant that has no media. Test with two real browsers.
  - The real Vercel and Render deploy, which you'll do yourself.
