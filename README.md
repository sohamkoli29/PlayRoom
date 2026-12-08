# PlayRoom

[![CI](https://github.com/sohamkoli29/PlayRoom/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sohamkoli29/PlayRoom/actions/workflows/ci.yml)
[![Secret scan](https://github.com/sohamkoli29/PlayRoom/actions/workflows/secret-scan.yml/badge.svg?branch=main)](https://github.com/sohamkoli29/PlayRoom/actions/workflows/secret-scan.yml)

PlayRoom is a free, browser-based games night for small groups of friends. Everyone signs in with Google, picks a game, creates or joins a room with a 6-character code, and plays together live with webcam, mic and chat. The first game is a co-op jigsaw puzzle; new games plug in through one interface.

<!-- Screenshot placeholder: add docs/images/screenshot.png (a room mid-game, about 1600 x 900) and replace this comment with:
![A PlayRoom room mid-game](docs/images/screenshot.png) -->
> _Screenshot coming soon._

## Features

- **Google sign-in** with a profile page: display name, total points and recent games.
- **Rooms by code**: create a room, share the 6-character code or an invite link, rejoin the same seat within 60 seconds after a refresh or dropped connection.
- **Lobby**: player list with ready toggles, host-only settings and Start, live updates for everyone.
- **Video, audio and chat** in one floating dock: Audio & Cam and Chat panels you can pin, drag and resize, with emoji reactions and keyboard shortcuts.
- **Server-authoritative games**: the game server holds the state, decides every point and saves results once at game over.
- **Co-op Jigsaw**: built-in posters or a temporary photo upload, five knob shapes, three cut styles, rotation, streaks and badges.
- **Pluggable games**: `pnpm new-game` scaffolds a working game in every package (see [Adding a game](docs/ADDING_A_GAME.md)).
- **Free tier only**: Vercel, Render, Neon, LiveKit Cloud and Cloudinary free plans.

## Stack

| Part | Technology | Hosted on |
| --- | --- | --- |
| Web app | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, shadcn/ui, Zustand | Vercel |
| Auth | Auth.js v5 (Google provider, Prisma adapter, JWT sessions) | Vercel |
| Game server | Node 22, Express, Socket.IO | Render |
| Database | Neon Postgres via Prisma 7 | Neon |
| Video and audio | LiveKit (`livekit-client`, `@livekit/components-react`) | LiveKit Cloud |
| Puzzle board | Konva (`react-konva`) | |
| Temporary uploads | Cloudinary (deleted at game end) | Cloudinary |
| Shared contracts | Zod schemas in `packages/shared` | |
| Monorepo | pnpm workspaces + Turborepo | |

## Monorepo layout

```text
apps/
  web/            Next.js app: pages, API routes, lobby, dock, game views (apps/web/games/)
  game-server/    Express + Socket.IO: rooms, lobby, chat, game modules (src/games/)
packages/
  shared/         Socket event names, Zod schemas, shared types (src/games/ for new games)
  db/             Prisma schema, seed script and Prisma client
  jigsaw-core/    Seeded jigsaw piece generator used by both apps
scripts/          new-game, prepare-posters, generate-sounds
docs/             Architecture, adding a game, milestone reports
```

Workspace packages ship TypeScript source that the apps compile directly.

## Quick start (local)

You need Node.js 22 (`.nvmrc`) and pnpm via corepack. Commands are for PowerShell; they work the same in bash.

```powershell
corepack enable
pnpm install
Copy-Item apps/web/.env.example apps/web/.env.local
Copy-Item apps/game-server/.env.example apps/game-server/.env
```

Fill in the two env files. Contributors: ask the maintainer for development keys and never commit them (only the `.env.example` files are tracked). Maintainers: the account setup is described below and in [DEPLOY.md](DEPLOY.md). Then:

```powershell
pnpm db:push
pnpm db:seed
pnpm dev
```

- Web: http://localhost:3000 (catalogue at http://localhost:3000/games)
- Game server health: http://localhost:4000/health

The minimum to sign in and open rooms is `DATABASE_URL`, `DIRECT_URL`, the three `AUTH_*` values and a matching `GAME_SERVER_SECRET` in both files. Video needs the LiveKit values; photo uploads need the Cloudinary values. Without them the rest still works.

## Documentation

| Doc | What it covers |
| --- | --- |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Setup, branches, commits, PR rules, hard rules, review |
| [docs/ADDING_A_GAME.md](docs/ADDING_A_GAME.md) | Step-by-step guide to building a new game |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System diagram, monorepo map, room data flow, where state lives |
| [AGENTS.md](AGENTS.md) | Rules for AI coding assistants (also read by `CLAUDE.md`) |
| [DEPLOY.md](DEPLOY.md) | Deploying to Vercel and Render |
| [SECURITY.md](SECURITY.md) | Reporting a vulnerability privately |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | Contributor Covenant |

## Detailed setup (maintainers)

### Database

In `apps/web/.env.local`, set `DATABASE_URL` (Neon **pooled** connection string, host contains `-pooler`) and `DIRECT_URL` (Neon **direct** connection string). The Prisma CLI in `packages/db` reads these from `apps/web/.env.local`, so they only live in one place for local dev. `pnpm db:push` creates the tables and `pnpm db:seed` adds the game catalogue (idempotent).

`pnpm dev` starts both apps together through Turborepo. The game server needs `GAME_SERVER_SECRET`, `DATABASE_URL` and `CLIENT_ORIGIN` in `apps/game-server/.env`, and the web app needs the same `GAME_SERVER_SECRET` plus `NEXT_PUBLIC_GAME_SERVER_URL` in `apps/web/.env.local`.

## Google OAuth setup

PlayRoom signs users in with Google through Auth.js v5. Sessions are signed JWT cookies; the `User` and `Account` rows are saved in Neon on first sign-in.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project (for example "PlayRoom").
2. **APIs & Services → OAuth consent screen**: choose **External**, fill in the app name and your email, and leave it in **Testing**. Under **Test users**, add your own Google account and each friend who will play. While in Testing, only these accounts can sign in.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type **Web application**:
   - Authorised JavaScript origins: `http://localhost:3000`
   - Authorised redirect URIs: `http://localhost:3000/api/auth/callback/google`
   - When you deploy (see DEPLOY.md), add the Vercel domain to both lists as well, e.g. `https://your-app.vercel.app` and `https://your-app.vercel.app/api/auth/callback/google`.
4. Copy the **Client ID** into `AUTH_GOOGLE_ID` and the **Client secret** into `AUTH_GOOGLE_SECRET` in `apps/web/.env.local`.
5. Generate `AUTH_SECRET` from `apps/web` (it writes the value into `.env.local`; remove any leftover placeholder `AUTH_SECRET` line):

   ```powershell
   npx auth secret
   ```

6. Restart `pnpm dev` and open http://localhost:3000, then **Get started**.

Every page except `/` and `/login` requires sign-in (enforced in `apps/web/proxy.ts`, Next.js 16's renamed middleware).

## Game server (live rooms)

`apps/game-server` is a long-running Node process (Vercel can't hold WebSockets). It owns everything live in a room: who is online, ready flags, host settings, chat, reactions and the running game. Neon is read when a room is first opened and written only when a player leaves, the host changes, the game starts, the game ends or an empty room closes, never per move.

How a browser connects:

1. The lobby (`/room/CODE`) calls `POST /api/socket-token`. Next.js checks the session and the room seat, then signs a 5-minute JWT (HS256, `GAME_SERVER_SECRET`) with `{ userId, name, image, roomCode }`.
2. Socket.IO connects to `NEXT_PUBLIC_GAME_SERVER_URL` with `auth: { token }`. `src/auth.ts` verifies it and rejects anything else. A fresh token is fetched on every reconnect.
3. The client sends `room:join { code }`; the server answers with `room:state` to everyone in the room.

Room rules (`src/rooms/RoomManager.ts`):

- A player can have several tabs open; they're online while any tab is connected.
- Closing every tab marks the player offline. Coming back within 60 seconds keeps the seat; after that the seat is freed as if they had left.
- Leaving (`room:leave` or the timeout) deletes the seat and hands host to the earliest-joined remaining player. During a game the seat row is kept until game over, so the leaver's score is still saved; then it's freed.
- An empty room is marked `FINISHED` after 10 minutes unless someone rejoins.
- Only the host changes settings (lobby only) and starts the game. Every other online player must be ready; a host alone can start.
- Chat: 1–300 characters, at most 5 messages per 5 seconds per player. Reactions use a fixed emoji set.

Every socket payload is checked with the Zod schemas in `packages/shared` (`schemas/socket.ts`), and both apps share the typed event maps in `socket-types.ts`.

Games plug in through the `GameModule` interface (`src/games/GameModule.ts`) and the slug → module map in `src/games/registry.ts`. `RoomManager` creates a module on `game:start`, routes every non-platform event to it, and on game over emits `game:over`, writes the scores (`RoomPlayer.score`, `User.totalPoints`) and puts the room back in `LOBBY` in one transaction. The results screen stays up until the host presses **Play again** (`game:again`). On the web side each game's view is listed in `apps/web/games/registry.ts` and loaded on demand.

Click Race (`click-race`, Milestone 6) is the platform test game: a 30-second round, +1 per tap, at most 15 counted taps per second per player, scores broadcast at most 10 times a second.

Production build: `pnpm build` bundles the server and the workspace packages into `apps/game-server/dist/index.js` with tsup; start it with `node dist/index.js` from `apps/game-server`. Deployment steps are in [DEPLOY.md](DEPLOY.md).

## Jigsaw pictures and settings (Milestone 10)

### Posters

The built-in pictures live in `apps/web/public/posters/` (1600 px on the long side, each under 500 KB) with 400 px thumbnails in `public/posters/thumbs/`. To add or replace them:

1. Put the full-size photos in `apps/web/posters-src/` (git-ignored). The file name becomes the title: `mountain-lake.jpg` → "Mountain lake".
2. Run from the repo root:

   ```powershell
   pnpm posters:prepare
   ```

   It centre-crops each photo to 4:3 (3:4 for portrait photos), resizes it, writes the JPEG and its thumbnail, and regenerates `packages/shared/src/poster-manifest.ts`. The first poster is the default. If `posters-src/` is missing or empty it uses `apps/web/posters-originals/` instead. It never deletes old files: it lists any that are no longer in the manifest so you can remove them yourself.

### Gallery uploads

The host can also pick **Upload from gallery** in the lobby (jpg, png, webp or heic). The browser fixes the orientation, shrinks the photo to at most 2048 px and 2 MB, and uploads it straight to Cloudinary with a signature from `POST /api/uploads/sign` (host of a lobby room only). The game server then checks it with the Cloudinary Admin API (it must be in `playroom/temp/` and tagged for this room) before anyone sees it.

Uploaded photos are temporary and never get a database row. `apps/game-server/src/cleanup/tempImages.ts` deletes the photo when the game ends, when the host picks another picture, when the room closes and when the game server restarts. A sweep at startup and every hour deletes anything in `playroom/temp/` older than 6 hours. Each deletion is logged as `[temp-images] deleted …`. After **Play again** following an uploaded photo, the picture goes back to the first poster and the host sees "Pick a new photo or poster".

Setup: create a free Cloudinary account, then copy the **Cloud name**, **API key** and **API secret** (Settings → API Keys) into both `apps/web/.env.local` and `apps/game-server/.env` as `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`. Restart `pnpm dev`.

### Piece settings

All settings are in the lobby (host only; everyone else sees them live):

- **Knob shape:** classic, peanut, round, square, or mixed (a seeded pick per edge).
- **Knobs per edge:** 1, or 2 (at about 1/3 and 2/3, both pointing the same way).
- **Cut style:** grid, wavy, or random (jittered corners and curved lines).
- **Rotation:** pieces start turned in 90° steps. Turn a piece by tapping its round handle, right-clicking it, or pressing **R**. A piece only locks in place when it's upright, and two pieces only join when they're turned the same way.

The shapes are generated in `packages/jigsaw-core`. Try every combination at `/dev/jigsaw` (dev only).

## LiveKit setup (video and audio)

Video and audio run on LiveKit Cloud's free **Build** plan. PlayRoom never relays media itself: each player sends one stream to LiveKit, which forwards it to the others. When the plan's monthly allowance is used up, new connections fail (they are never billed) and the room shows "Video is unavailable right now — the game still works".

1. Sign in at [cloud.livekit.io](https://cloud.livekit.io) and create a project (for example "playroom").
2. **Settings → API keys**: create a key. Copy the **API key** into `LIVEKIT_API_KEY` and the **API secret** into `LIVEKIT_API_SECRET` in `apps/web/.env.local`.
3. Copy the project's **WebSocket URL** (starts with `wss://`) into `NEXT_PUBLIC_LIVEKIT_URL` in the same file.
4. Restart `pnpm dev`. When you deploy (see DEPLOY.md), add the same three variables to Vercel. The game server needs none of them.

How the call works:

- `/room/CODE` mounts one LiveKit room (`playroom-CODE`) for the whole page (`components/call/call-provider.tsx`), so the call stays connected from lobby to game to results.
- Pressing **Join call** calls `POST /api/livekit-token`. Next.js checks the session and room seat, then signs a 2-hour token with `livekit-server-sdk` (identity = user id, name = display name, metadata = `{ image }`). The API secret stays on the server.
- Camera is published at 360p / 15 fps with simulcast; adaptive stream and dynacast mean hidden or collapsed tiles stop downloading video.
- The pre-join panel remembers camera/mic on-off and chosen devices in `localStorage`. Phones start with the camera off.
- Shortcuts: **M** toggles the mic, **V** the camera (ignored while typing).
- A tab hidden for over 5 minutes leaves the call and rejoins when it's visible again. Leaving the room, or the page, ends the call.
- If the camera or mic is blocked, the player joins without it and sees how to allow it. If the token or connection fails, the game keeps working and a Retry button appears.

## In the room: the communication dock (Milestone 11)

Video and chat live in one floating **+** bubble (bottom-right at first), so the board keeps the whole screen.

- Tap **+** for two sub-bubbles: **Audio & Cam** (tiles, grid/speaker layout, mic, camera, devices, leave/rejoin; the pre-join check before you join) and **Chat** (messages, reactions, input).
- **Pin** a panel to keep it open as a small window: drag it by its header, resize it from the corner. Unpinned panels are popovers that close when you click elsewhere, press Esc or open the other one.
- Drag the bubble to any corner; it slides clear of the scoreboard and timer. Your corner, pins and window spots are remembered on this device (`localStorage`, key `playroom:dock`).
- First time: both panels pinned in the lobby, both closed during a game, Audio & Cam pinned on the results screen. After you change one, your choice wins.
- The bubble shows a red dot when your mic is muted, a green ring while someone speaks and the unread chat count. New messages flash a one-line preview beside it for 3 seconds.
- Phones (under 768 px): panels open as bottom sheets (swipe down to close); a pinned panel shrinks to a mini view above the bottom edge.
- Shortcuts (not while typing): **M** mic, **V** camera, **C** chat, **Esc** closes the open popover.

Also in Milestone 11: game sounds (mute with the speaker button next to **Leave**, remembered per device; phones also buzz on a correct placement), a 100-piece cap when the host is on a phone or tablet, loading skeletons, error boundaries around the game and the dock, custom 404/500 pages, and a new landing page. `/dev/*` pages answer 404 in production builds. Click Race is retired: disabled by the seed and hidden from the catalogue (`games/catalog.ts` → `HIDDEN_GAMES`), but its code stays. The sounds are generated by `scripts/generate-sounds.py`.

## Root scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Web (:3000) and game server (:4000) in watch mode |
| `pnpm build` | Production builds: web (`.next`) and game server (`apps/game-server/dist`) |
| `pnpm typecheck` | `tsc --noEmit` across the workspace |
| `pnpm lint` | ESLint across the workspace |
| `pnpm test` | Vitest unit tests (packages/jigsaw-core, apps/game-server, apps/web dock logic) |
| `pnpm db:generate` | Regenerate the Prisma client (also runs after `pnpm install` and before dev/build/typecheck) |
| `pnpm db:push` | Sync `packages/db/prisma/schema.prisma` to Neon |
| `pnpm db:seed` | Insert the default games (idempotent) |
| `pnpm db:studio` | Open Prisma Studio |
| `pnpm posters:prepare` | Resize `apps/web/posters-src/` into the built-in posters and regenerate the manifest |
| `pnpm check:budgets` | Check every game's client JS and asset sizes against the performance budget (also runs in CI) |
| `pnpm ci:check` | Run what CI runs on a PR: typecheck, lint, test, build and the game budgets (see "CI and deployments" in [CONTRIBUTING.md](CONTRIBUTING.md)) |
| `pnpm new-game <slug> "<Name>"` | Scaffold a new game from the templates (see [docs/ADDING_A_GAME.md](docs/ADDING_A_GAME.md)); add `--dry-run` to preview |

## Deploying

See [DEPLOY.md](DEPLOY.md): Vercel for `apps/web`, Render (`render.yaml`) for the game server. Both deploy from GitHub on a merge to `main`; GitHub Actions only checks code and never deploys (see "CI and deployments" in [CONTRIBUTING.md](CONTRIBUTING.md)).

## Environment variables

See `apps/web/.env.example` and `apps/game-server/.env.example`. All `.env*` files except the examples are git-ignored. Never commit real keys.

## Data rules

The database stores only durable data (users, rooms, results). Live game state stays in the game server's memory and is never written per move. Uploaded gallery photos never get a database row and are deleted from Cloudinary when the game ends (by the game server, see "Gallery uploads" above).
