# Milestone 9 report: Scoring, streaks, badges and the end screen

## 1. What was built

- **Scoring rules** live in one pure module, `apps/game-server/src/games/jigsaw/scoring.ts`, with no sockets and no timers. Twenty Vitest tests cover it.
  - A correctly placed piece is worth +10, plus +5 for an edge or +15 for a corner. A corner gets the +15 instead of the edge bonus, so it is worth 25.
  - Joining correct neighbours off the board is worth +5 per join event.
  - Placing a whole group credits every newly placed piece in it to the player who dropped it. A piece is only ever scored once.
  - Streaks are per player. A streak continues while each placement comes within 30 s of that player's previous one. From the 3rd placement on, placement points are ×1.5, rounded per piece. Each player has a current streak and a best streak.
  - Finishing the puzzle gives +50 to every player still in the room. There is no bonus when the time runs out, and points never go down.
- **Server.** `JigsawGame` sends the real points in `piece:placed` and `piece:snapped`, and `piece:placed` also carries the `multiplier`.
  - It sends `score:update { userId, score, streak, bestStreak }` after every change. That includes a streak running out: the server checks every second.
  - Scores travel in `jigsaw:state`, so a refresh or a late join gets them.
- **Badges** are decided at game over:
  - MVP: highest score
  - Edge Master: most edge and corner pieces placed
  - Speed Demon: longest best streak
  - Team Player: most joins
  - Finisher: placed the last piece
  
  Ties go to everyone tied, and a badge needs a count above 0. There is no Finisher when the time runs out.
- **Saving at game over** is one idempotent transaction:
  - It writes a `GameResult` row per player. The guard is the game's id: a repeated `game:over` or a retried write saves nothing the second time.
  - `RoomPlayer` gets score, placed, bestStreak and badges, exactly as the end screen shows them.
  - `User.totalPoints` goes up by the score. Click Race uses the same path.
- **In-game UI:**
  - A floating "+15" popup appears where points were scored, in the scorer's seat colour. Everyone sees it, and "×1.5" is added when a streak boosts it.
  - A live scoreboard shows rank, avatar, name, score, placed count, and a flame with the streak count while ×1.5 is on. Rank changes animate with Framer Motion.
  - You get a small toast when your own streak starts and when it ends.
- **End screen:**
  - The team result: completed or time's up, team time, pieces placed out of the total, and a thumbnail of the picture.
  - Ranked players with score, pieces placed, best streak, and badges as icons with tooltips. The MVP row is highlighted.
  - "Play again" for the host (same settings, back to the lobby) and "Leave".
- **Profile page:** total points, games played, puzzles completed, and your last 10 games (game, date, score and badges).

## 2. Files

**New**
- `apps/game-server/src/games/jigsaw/scoring.ts`, `apps/game-server/test/scoring.test.ts`
- `packages/shared/src/badges.ts` (badge ids, names and descriptions)
- `apps/web/games/jigsaw/score-popups.tsx`, `apps/web/games/jigsaw/scoreboard.tsx`
- `apps/web/components/badge-icons.tsx`
- `docs/milestones/M9-scoring-report.md` (this report)

**Changed**
- `packages/db/prisma/schema.prisma`: `RoomPlayer.bestStreak` and `RoomPlayer.badges`, plus the new `GameResult` model
- `packages/shared/src/`:
  - `schemas/jigsaw-events.ts`: points constants, `scoreUpdateSchema`, scores on seats, `multiplier` on `piece:placed`
  - `schemas/socket.ts`: `game:over` scores get `bestStreak` and `badges`; the payload gets a `jigsaw` team summary; `credits` is removed
  - `results.ts`: the M6 credits were removed
  - `index.ts`
- `apps/game-server/src/games/GameModule.ts`, `games/jigsaw/JigsawGame.ts`, `rooms/RoomManager.ts`, `rooms/room-db.ts`
- `apps/game-server/test/jigsaw-game.test.ts`
- `apps/web/store/jigsaw-store.ts`
- `apps/web/games/jigsaw/`: `use-jigsaw-sync.ts`, `board.tsx`, `sidebar.tsx`, `jigsaw-game.tsx`
- `apps/web/components/room/results-screen.tsx`, `apps/web/app/profile/page.tsx`
- `apps/web/package.json` (adds `framer-motion`), `pnpm-lock.yaml`

## 3. Manual steps for you

Run these in PowerShell at the repo root:

1. `corepack pnpm install`: adds framer-motion and regenerates the Prisma client.
2. `corepack pnpm db:push`: **needed this time.** It adds two RoomPlayer columns and the GameResult table to Neon. Both are additive, with defaults, so no data is lost.
3. Restart `corepack pnpm dev`.

No new accounts or env vars.

## 4. How to test it yourself (PowerShell)

1. Run `corepack pnpm test`, `corepack pnpm typecheck`, `corepack pnpm lint` and `corepack pnpm build`.
2. Run `corepack pnpm dev`. Open http://localhost:3000 in Chrome, in an Incognito window and in a second browser, each signed in as a different Google test user.
3. The host creates a Co-op Jigsaw room with 12 or 24 pieces. The others join and get ready, and the host starts.
4. **Points:**
   - Place an inner piece: "+10" floats up in your colour on every screen.
   - An edge piece gives "+15", and a corner gives "+25".
   - Join two neighbours off the board: "+5".
5. **Streak:** place 3 pieces within 30 s of each other.
   - The 3rd popup reads "+15 ×1.5" for an inner piece.
   - Your scoreboard row gets a flame with "3", and you get a "🔥 Streak!" toast.
   - Wait 30 s: the flame goes away and you get "Streak over after N placements".
6. **Group credit:** player B joins two pieces, player C drops the pair on its spot. Both pieces' points go to C.
7. **Refresh:** press F5 mid-game. The scoreboard comes back with the same scores and streaks.
8. **Forged events:** run the M8 console snippet with `s.emitWithAck("score:update", { userId: "<your id>", score: 9999, streak: 9, bestStreak: 9 })`. You get `{ ok: false, error: "Unknown game event" }`, and no score changes anywhere.
9. **End screen:** finish the puzzle. You should see:
   - "Completed!", the team time, "12 / 12" and the picture
   - players ranked by score, with placed counts and best streaks
   - badge icons whose tooltips name each badge
   - the MVP row highlighted
   - Play again for the host, and Leave
10. **Neon:** in `corepack pnpm db:studio`, check three things for that room:
    - `RoomPlayer.score`, `placed`, `bestStreak` and `badges` equal the end screen.
    - There is one `GameResult` row per player.
    - Each `User.totalPoints` rose by exactly that player's score.
11. **Profile:** open /profile. It shows total points, games played, puzzles completed, and the game in "Recent games" with its badges.
12. **Time's up:** a 10-minute game left to run out shows "Time's up" and gives no +50.
13. **Click Race** still works: its results show points, and totalPoints rises by the click score.

## 5. Suggested commit message

```text
feat(jigsaw): add server-side scoring, streaks, badges, end screen and profile history
```

## 6. Differences from the doc or brief, and why

1. **No 60 s Neon snapshot.** This follows your 6 Dec decision and hard rule 5. Scores live in the game server's memory and in `jigsaw:state`, which covers refreshes and late joins. A server restart mid-game still loses the game, as in M8.
2. **`User.totalPoints` now gets the raw score** (your choice on today's card). The M6 rank-based credits (`creditsFor`, `CREDIT_REWARDS`) and the "+N credits" line are removed. The profile label is now "Total points", and Click Race adds its click score the same way.
3. **Schema additions:**
   - `RoomPlayer.bestStreak Int @default(0)` and `RoomPlayer.badges String[] @default([])`, as the brief asked.
   - **New `GameResult` table** (not in the brief): one row per player per finished game. Its columns are gameId, roomId, userId, score, placed, bestStreak, badges, completed and endedAt, with a unique key on (gameId, userId). It is written only at game over, so rule 5 still holds. It is needed because RoomPlayer has one row per room. After "Play again", or when a player leaves, the profile couldn't show "last 10 games" or "puzzles completed" from RoomPlayer alone. The unique key is also the guard that stops a repeated game over from double-counting.
4. **RoomPlayer is now overwritten, not added to.** M6 summed scores across "Play again" rounds. Now RoomPlayer holds the room's latest game, so it matches the end screen exactly. The full history is in GameResult.
5. **Games played and puzzles completed count from GameResult.** Games finished before M9 aren't counted. Old totalPoints (credits) stay as they are.
6. **Streak details the brief left open:**
   - One drop that locks in a whole group counts as one placement for the streak.
   - Joins don't extend a streak.
   - ×1.5 applies to piece points only, not to joins or the +50.
   - "Within 30 s" includes exactly 30 s.
   - The flame and the toasts mean the ×1.5 streak (3 or more placements).
7. **A join that also lands on its spot** earns the +5 for the join and the piece points.
8. **Badge ties and counts:**
   - Speed Demon goes to the longest best streak, so in a short game several players can tie on it.
   - MVP is decided after the +50 bonus.
9. **Payload additions:**
   - `piece:placed` has `multiplier`.
   - `jigsaw:state` and `jigsaw:seats` seats have `score`, `streak` and `bestStreak`.
   - `game:over` scores have `bestStreak` and `badges`, and the payload has `jigsaw { piecesPlaced, piecesTotal, imageUrl }`.
10. **framer-motion** was added to the web app. The doc's stack lists Framer Motion, but it wasn't installed yet.

## Verification

**In the cloud copy (Linux, local PostgreSQL 16 instead of Neon, production builds)**
- `pnpm test` passes: 37 jigsaw-core tests and 36 game-server tests. The game-server tests are 20 scoring tests and 16 game tests. `pnpm typecheck`, `pnpm lint` and `pnpm build` all pass.
- The scoring tests cover:
  - +10, +15 and +25
  - corner instead of edge
  - group credit going to the dropper
  - no double scoring
  - unknown pieces
  - +5 joins
  - the 3rd placement getting ×1.5 with Math.round, and exactly 30 s still counting
  - a streak breaking after 30 s and restarting at 1
  - streaks being per player, and joins not extending them
  - streak expiry
  - +50 only once, only for players present, and not on time-up
  - scores never going down
  - every badge, including ties, zero counts and no Finisher on time-up
- The game tests also cover:
  - real points in the payloads and `score:update`
  - a streak breaking through the sweep
  - scores in `jigsaw:state`
  - forged `score:update` and `piece:placed` doing nothing
  - full game-over scores and badges
  - no completion bonus on time-up
- 3-player run with headless Chrome tabs signed in as Ana, Ben and Cy on a 12-piece puzzle: **36/36 checks passed.**
  - Placements came from scripted sockets for the same users.
  - Ana's 3rd placement was 23 (15 × 1.5).
  - Her streak toast showed only for her, and Ben's scoreboard showed her flame.
  - Ben's join gave +5, and Cy got both pieces of the group.
  - Forged events were refused.
  - After F5 the scoreboard was the same.
  - The streak ended after 30 s, with a toast for Ana, and the flame was gone.
  - Final scores equalled placements + joins + 50.
  - Badges were Ana: MVP, Edge Master and Speed Demon; Ben: Speed Demon (tied at 3) and Team Player; Cy: Finisher.
  - RoomPlayer, GameResult and totalPoints equalled the end screen for all three.
  - The end screen showed "Completed!" and 12 / 12, and the badge tooltips worked.
  - The profile showed the game.
- The idempotency guard was tested against the database. Two concurrent saves for the same game plus a third one later: one saved, one was rolled back by the unique key, and the third returned "already saved". totalPoints went up once.
- Click Race, 2 players: game over scores of 30 and 15. totalPoints rose by 30 and 15, and RoomPlayer matches.

**Not tested:** real Google sign-ins, real Neon (needs your `db:push`), and the 10-minute time limit in real time (unit-tested with fake timers).
