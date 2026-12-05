# Milestone 3: Catalogue and rooms — report

## 1. What was built

- **Shared (`packages/shared`)**: `createRoomSchema`, `joinRoomSchema`, `roomCodeSchema`, and `jigsawSettingsSchema` with the defaults you listed (48 pieces, classic, 1 knob per edge, `grid` cut, no rotation, ghost image on, `timeLimit: null`, `image: { source: "poster", slug: "mountain-lake" }`). The room-code helper (`room-code.ts`) has the alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, `generateRoomCode`, and `normalizeRoomCode`, which trims, uppercases, and strips spaces and dashes.
- **`/games`**: a responsive grid of cards from the `Game` table (thumbnail, name, player range) linking to `/games/[slug]`. Draw & Guess and Trivia Night appear greyed out as "Coming soon".
- **`/games/[slug]`**: the game's name, description and player range, then **Create room** and **Join with code**. The code input is six boxes (shadcn `input-otp`): typing is uppercased, and pasting `k7q-x4m` or a whole invite link fills all six. Errors show inline ("No room with that code", "That room is full", "That game has already finished", and a format hint). An unknown or disabled slug returns 404.
- **APIs**: every route needs a session, every body is checked with the shared Zod schemas, and errors come back as `{ error, code? }` JSON.
  - `GET /api/games`: enabled games.
  - `POST /api/rooms`: creates the room with a unique code (retries on a collision), default settings and you as host, and seats you, all in one transaction. Returns `201 { code }`.
  - `POST /api/rooms/join`: returns 404 if the room doesn't exist, 410 if it's finished and 409 if it's full. If you're already a member, it succeeds and changes nothing. It upserts your `RoomPlayer`.
  - `GET /api/rooms/[code]`: status, game, host, settings and players (id, display name, avatar, isHost). Members only: anyone else gets 403.
  - `POST /api/rooms/[code]/leave`: removes your seat in one transaction. If you were host, the earliest-joined remaining player becomes host. If nobody is left, the room becomes `FINISHED` with `finishedAt` set.
- **`/room/[code]` (lobby shell)**: the invite link is `/room/CODE?join`. Opening it joins you automatically, then redirects to the plain `/room/CODE`. If the join fails, you get a friendly page with **Back to games**. Opening the plain `/room/CODE` when you're not a member shows a **Join room** button instead of joining, so a page refresh can never seat anyone. The page shows the big room code, **Copy code** and **Copy invite link** buttons (with toasts), the game name, the player list with avatars, display names and a Host badge, a read-only settings summary, and a **Leave** button. `AutoRefresh` calls `router.refresh()` every 5 seconds, skips hidden tabs, and is marked `TODO(M4)` to be replaced by Socket.IO.
- **Header**: a **Join a room** button opens a dialog with the same six-box input. The dialog closes when the join succeeds.

## 2. Files created or changed

Created
- `packages/shared/src/room-code.ts`
- `packages/shared/src/schemas/room.ts`, `packages/shared/src/schemas/jigsaw.ts`
- `apps/web/lib/rooms.ts` (create, join, leave, getRoomForMember), `lib/api.ts`, `lib/post-json.ts`, `lib/posters.ts`
- `apps/web/app/api/games/route.ts`
- `apps/web/app/api/rooms/route.ts`, `rooms/join/route.ts`, `rooms/[code]/route.ts`, `rooms/[code]/leave/route.ts`
- `apps/web/app/games/[slug]/page.tsx`
- `apps/web/app/room/[code]/page.tsx`, `not-found.tsx`
- `apps/web/components/room/`: `room-code-input.tsx`, `join-room-form.tsx`, `join-room-dialog.tsx`, `create-room-button.tsx`, `share-buttons.tsx`, `join-this-room.tsx`, `player-list.tsx`, `settings-summary.tsx`, `leave-room-button.tsx`, `auto-refresh.tsx`
- `apps/web/components/ui/badge.tsx`, `input-otp.tsx` (shadcn)
- `apps/web/public/games/draw-guess.svg`, `trivia.svg`
- `docs/milestones/M3-rooms-report.md`

Changed
- `packages/db/prisma/schema.prisma`: `Game.description String?`
- `packages/db/prisma/seed.ts`: descriptions, the two disabled placeholder games, and re-runs now update existing rows
- `packages/shared/src/index.ts`: new exports
- `apps/web/app/games/page.tsx`: Play links and coming-soon cards
- `apps/web/components/site-header.tsx`: the Join a room dialog
- `apps/web/package.json`, `pnpm-lock.yaml`: `input-otp` (added by the shadcn CLI)

## 3. Manual steps for you

1. Restart `pnpm dev`. The server running on port 3000 still has the old Prisma client, which doesn't know about `Game.description`.
2. Nothing else. I already ran `pnpm db:push` (it only adds the nullable `description` column) and `pnpm db:seed` against Neon.

## 4. How to test it yourself

```powershell
pnpm dev
```

1. Sign in as user A. Go to `/games` → **Play** on Co-op Jigsaw → **Create room**. You land on `/room/XXXXXX` as Host, with "Players 1/8" and the default settings listed.
2. **Copy invite link**. In a second browser (or a private window), sign in as Google test user B and open the link. B joins automatically, and A's list shows B within about 5 seconds without reloading.
3. As B, **Leave**, then use **Join a room** in the header and type the code in lower case. You're back in, which shows joining by code works.
4. As A (host), click **Leave**. Within 5 seconds, B's page shows B as Host and "Players 1/8".
5. As B, click **Leave**. The room is now `FINISHED`, and opening its link shows "That game has already finished" with **Back to games**.
6. Try the code `ZZZZZZ` in the join box ("No room with that code") and open `/room/ZZZZZZ` ("Room not found").
7. Full room: you'd need 9 test users. My script covered this (see below).

**What I verified here:** `pnpm install`, `typecheck`, `lint` and `build` all pass. I ran a production build on port 3005 with temporary users, all deleted afterwards. An API script passed every check:
- creating a room requires a session; disabled games and bad settings are rejected
- the defaults are stored, and the room code is valid
- non-members get 403; codes in lower case or with dashes are accepted
- re-joining changes nothing, and opening an invite link joins automatically
- unknown → 404, full → 409, finished → 410, and an invite link to a full room shows the friendly page
- host passes to the earliest-joined player, then to the next; the last leave finishes the room
- the catalogue, game page and 404 pages render

(One check showed as "failed" only because Postgres stores JSON keys in a different order; the values were right.)

In the browser I also checked:
- the six boxes uppercase what you type, and a pasted invite link fills them
- inline errors appear
- creating a room works
- a second user joining appeared on the host's page within one refresh tick
- Leave sends you to `/games` and hands host to the other player
- the header dialog joins and closes

**Not tested:** two real Google accounts (steps 2 to 5 above).

## 5. Suggested commit message

```
feat(rooms): add game catalogue, room create/join/leave APIs, room codes and lobby shell
```

## 6. Differences from the doc (and notes on your brief)

1. **`Game.description` column added.** Your brief asks the game page to show a description, but the doc's `Game` model has no such field. The column is nullable and was added with `db:push`.
2. **The default poster has no image file yet.** Settings default to `{ source: "poster", slug: "mountain-lake" }`, and `lib/posters.ts` lists it, but `public/posters/mountain-lake.jpg` arrives with the other posters in Milestone 10 (the doc puts posters there). Nothing displays the image before then.
3. **Leaving writes to the database.** The doc limits writes to login, room create, player join and game end. Leave deletes a `RoomPlayer` row and may update `Room` (host or `FINISHED`), because you asked for it. It's still a user action, not per-move state. In a `FINISHED` room, Leave doesn't delete your seat, so your profile's "games played" history survives. From Milestone 4, a leave during `PLAYING` should probably keep the seat for end-game scores. I'll raise that in M4/M9.
4. **Only the invite link (`?join`) joins automatically, as a write on page load.** The first version auto-joined on any visit to `/room/CODE`. That caused the bug you found: a 5-second refresh that raced the Leave click re-seated the old host, so the count stayed at 2/8. Now the `?join` flag is removed with a redirect right after joining (and also when a member opens the link), so refreshes never write. A link-preview bot can't trigger the join either, because the proxy sends signed-out requests to the login page. The `?join` flag survives that login redirect.
5. **`timeLimit` is in minutes** (`10 | 20 | 30 | null`).
6. **"Full" counts current seats.** Leaving frees your seat. Two people racing for the last seat at the same moment could both get in. That's harmless for rooms of 2–8 friends, and the M4 game server can enforce live limits.
7. **`AutoRefresh` skips hidden tabs**, so a lobby left open in the background doesn't keep waking Neon.
8. **"Join with code" on the catalogue page was moved to the header dialog**, so it's available on every signed-in page.
9. **Rooms closing 10 minutes after the last player leaves** needs live presence, so it belongs to the M4 `RoomManager`.
