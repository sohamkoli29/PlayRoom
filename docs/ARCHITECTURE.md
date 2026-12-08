# PlayRoom architecture

PlayRoom is two apps and three shared packages in one pnpm + Turborepo monorepo, on free tiers: a Next.js web app on Vercel, a Node game server on Render, Postgres on Neon, video on LiveKit Cloud and temporary photos on Cloudinary.

## System diagram

```mermaid
flowchart LR
  subgraph Browser["Player's browser"]
    UI["Next.js pages + game views<br/>(React, Zustand, Konva)"]
  end

  subgraph Vercel["Vercel (Hobby)"]
    WEB["apps/web<br/>pages, Auth.js, API routes<br/>/api/rooms, /api/socket-token,<br/>/api/livekit-token, /api/uploads/sign"]
  end

  subgraph Render["Render (free)"]
    GS["apps/game-server<br/>Express + Socket.IO<br/>RoomManager + GameModules"]
  end

  NEON[("Neon Postgres<br/>users, games, rooms, results")]
  LK["LiveKit Cloud<br/>WebRTC SFU"]
  CLD["Cloudinary<br/>playroom/temp/ only"]
  GOOGLE["Google OAuth"]

  UI -- "HTTPS: pages, sign-in, tokens" --> WEB
  WEB -- "OAuth" --> GOOGLE
  WEB -- "Prisma: sign-in, create/join/leave room" --> NEON
  UI -- "Socket.IO + 5-min JWT" --> GS
  GS -- "Prisma: load room, start, game over, close" --> NEON
  UI -- "WebRTC + LiveKit token" --> LK
  UI -- "signed upload" --> CLD
  GS -- "verify + delete temp photos" --> CLD
```

Vercel and the game server never call each other. They share `GAME_SERVER_SECRET`: the web app signs a 5-minute socket token (`POST /api/socket-token`) after checking the session and the room seat, and the game server verifies it on connect (`apps/game-server/src/auth.ts`). LiveKit works the same way with its own key: `POST /api/livekit-token` signs a 2-hour token for room `playroom-<CODE>`. Media never passes through PlayRoom's servers.

## Monorepo map

```text
apps/web/                     Next.js 16 (App Router) → Vercel
  app/                        Routes: / (landing), /login, /games, /games/[slug], /room/[code], /profile, /api/*
  components/room/            Lobby, player list, share buttons, results screen, settings summary
  components/dock/            Floating communication dock (bubble, panels, pin/drag, layout)
  components/call/            LiveKit call provider, tiles, controls, pre-join
  components/ui/              shadcn/ui components
  games/                      Client game registry (registry.ts), catalogue extras (catalog.ts), one folder per game
  lib/                        auth.ts, rooms.ts, socket.ts, livekit.ts, cloudinary.ts, posters.ts, sounds.ts, ...
  store/                      Zustand stores (room, call, dock, jigsaw)
  public/games/, public/posters/  Catalogue thumbnails, built-in jigsaw posters

apps/game-server/             Node 22 + Express + Socket.IO → Render
  src/index.ts                Bootstrap, CORS, /health, temp-photo sweeper, shutdown
  src/auth.ts                 Socket handshake JWT check
  src/handlers/platform.ts    Platform events → RoomManager; every other event → the running game
  src/rooms/RoomManager.ts    In-memory rooms: presence, ready, settings, start, reconnection, game over
  src/rooms/room-db.ts        Every Neon read/write the game server makes
  src/games/                  GameModule interface, server registry, one folder per game
  src/cleanup/tempImages.ts   Cloudinary temp-photo verify/delete and hourly sweep
  test/                       Vitest

packages/shared/              Event names, Zod schemas, socket event maps, shared helpers
  src/schemas/                Platform schemas (room, socket, call, profile) and the older game schemas
  src/games/                  New games' shared code (one folder per game, _template starter)
packages/db/                  Prisma schema, client (adapter-pg) and seed
packages/jigsaw-core/         Seeded jigsaw piece/edge generator used by both apps

scripts/new-game.mjs          Scaffolds a game from the templates
scripts/prepare-posters.mjs   Builds the jigsaw posters and manifest
```

Workspace packages export TypeScript source; Next.js transpiles them and tsup bundles them into the game server's `dist/index.js`.

## Data flow for a room

1. **Sign in.** Auth.js (Google provider) creates or updates the `User` and `Account` rows on first sign-in. Sessions are signed JWT cookies; `apps/web/proxy.ts` protects every page except `/` and `/login`.
2. **Create.** On `/games/<slug>` the host presses Create room. `POST /api/rooms` checks the game is enabled, fills in default settings with the game's Zod schema, picks a 6-character code and writes the `Room` and the host's `RoomPlayer` in one transaction.
3. **Join.** Friends type the code (`POST /api/rooms/join`) or open `/room/CODE?join`. The web app adds a `RoomPlayer` row if there is a free seat.
4. **Connect.** The room page asks `POST /api/socket-token` for a token, connects to the game server and sends `room:join`. The game server loads the room from Neon once, keeps it in memory and broadcasts `room:state` to everyone in the room.
5. **Lobby.** Ready toggles, host settings (`room:settings`), chat and reactions are memory-only and broadcast live.
6. **Call.** Independently, **Join call** asks `POST /api/livekit-token` and connects to LiveKit. The call stays up through lobby, game and results.
7. **Start.** The host sends `game:start`. The game server checks the start rules, writes `PLAYING` plus the final settings to Neon (one write), creates the game's `GameModule` from the registry and calls `onInit`.
8. **Play.** Game events go from the browser to the game server, which routes them to the module. The module validates, updates its memory state and broadcasts. Nothing is written to Neon.
9. **Game over.** The module calls `endGame`. The game server emits `game:over`, deletes any temporary photo, and writes the results in one idempotent transaction (`GameResult` rows, `RoomPlayer` scores, `User.totalPoints`), with the room back in `LOBBY`.
10. **Play again or leave.** The host's `game:again` clears the results. Leaving frees the seat; an empty room is marked `FINISHED` after 10 minutes.

Reconnects: a refreshed or dropped tab fetches a fresh token, sends `room:join` again and gets `room:state`; a running game's `onJoin` resends its full state. A seat is kept for 60 seconds after a player's last tab closes.

## Where state lives

| State | Lives in | Written to Neon? |
| --- | --- | --- |
| Users, Google accounts, display names, total points | Neon (`User`, `Account`) | On sign-in, profile edit and game over |
| Game catalogue | Neon (`Game`), from `pnpm db:seed` | By the seed only |
| Rooms, codes, host, status, final settings | Neon (`Room`) | Create, host change, start, game over, close |
| Seats | Neon (`RoomPlayer`) | Join, leave, game over |
| Results history | Neon (`GameResult`) | Once per game, at game over |
| Who is online, ready flags, settings before start | Game server memory (`RoomManager`) | No (settings once, at start) |
| Chat messages and reactions | Game server memory, broadcast only | Never |
| Running game state (boards, timers, locks, scores so far) | Game server memory (`GameModule`) | Never; only final scores |
| Video and audio | LiveKit Cloud | Never |
| Uploaded jigsaw photos | Cloudinary `playroom/temp/`, referenced in room settings | Never as a row; deleted at game end, sweep after 6 hours |
| Built-in posters, thumbnails, sounds | The repo (`apps/web/public/`), served by Vercel | No |
| Dock layout, sound mute, call device choices | The browser's `localStorage` | No |

If the game server restarts mid-game, live state is lost by design: the room goes back to the lobby with a notice. This keeps Neon usage tiny and inside the free plan.

## Further reading

- [ADDING_A_GAME.md](ADDING_A_GAME.md): the game plug-in contract in detail.
- [../README.md](../README.md): setup, the dock, jigsaw settings, root scripts.
- [../DEPLOY.md](../DEPLOY.md): Vercel and Render.
- `docs/milestones/`: what each milestone built and why.
