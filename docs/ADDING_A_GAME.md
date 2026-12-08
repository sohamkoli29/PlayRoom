# Adding a game to PlayRoom

This guide takes you from an idea to a playable, reviewable game. The platform already does rooms, the lobby, video, chat, results and saving scores; a game only brings its rules and its board.

**Fast path:**

```powershell
pnpm new-game word-chain "Word Chain"
pnpm typecheck; pnpm lint; pnpm test
```

That creates a small working game (a timed "press the button" round) in every package and registers it. You then replace its rules and board with yours. The rest of this guide explains what was generated and how the pieces fit.

Contents: [What the platform gives you](#what-the-platform-gives-every-game) · [Folder layout](#folder-layout) · [The generator](#the-generator-pnpm-new-game) · [Registering](#registering-a-game) · [Contracts](#the-contracts) · [Event lifecycle](#event-lifecycle) · [Settings](#settings) · [Scoring and persistence](#scoring-and-persistence) · [The dock and video](#the-dock-and-the-video-call) · [Performance budget](#performance-budget-for-new-games) · [Testing](#testing) · [Definition of done](#definition-of-done-for-a-new-game) · [Walkthrough: Click Race](#walkthrough-click-race-the-minimal-real-game) · [Known limits](#known-platform-limits)

## What the platform gives every game

| The platform does this for you | Where it lives |
| --- | --- |
| Google sign-in, profile, total points | `apps/web/lib/auth.ts`, `apps/web/proxy.ts`, `apps/web/app/profile/` |
| Catalogue card and game page with Create / Join | `apps/web/app/games/`, from the `Game` table |
| Room codes, invite links (`/room/CODE?join`), seats, max players | `apps/web/lib/rooms.ts`, `apps/web/app/room/[code]/page.tsx` |
| Live presence, reconnect within 60 s, host handover, room close after 10 min empty | `apps/game-server/src/rooms/RoomManager.ts` |
| Lobby: player list, ready toggles, host Start, start rules (`minPlayers`, everyone ready) | `apps/web/components/room/lobby.tsx`, `packages/shared/src/lobby.ts` |
| Video, audio, chat and reactions in the floating dock | `apps/web/components/dock/`, `apps/web/components/call/` |
| Routing your events to your module, rate-limited chat, error isolation (a throwing module can't crash the server) | `apps/game-server/src/handlers/platform.ts`, `RoomManager.ts` |
| Results screen with ranks, medals, badges, Play again and Leave | `apps/web/components/room/results-screen.tsx` |
| Saving results once, idempotently, at game over | `apps/game-server/src/rooms/room-db.ts` (`saveGameResults`) |

| Your game provides this | Where it goes |
| --- | --- |
| Settings schema (Zod, with defaults), event names, payload schemas | `packages/shared/src/games/<slug>/` |
| The rules: a `GameModule` that holds state, validates input, scores and ends the game | `apps/game-server/src/games/<slug>/` |
| Unit tests for the rules | `apps/game-server/test/<slug>.test.ts` |
| The board: a React view that draws state and sends input | `apps/web/games/<slug>/` |
| A catalogue thumbnail (400 × 240) | `apps/web/public/games/<slug>.svg` (or `.png`) |
| A seed row and one line of lobby rules | `packages/db/prisma/seed.ts`, `apps/web/games/catalog.ts` |

## Folder layout

```text
packages/shared/src/games/<slug>/
  settings.ts        Zod settings schema (every field has a default) and the slug constant
  events.ts          Event names, client-event allow-list, payload and state schemas
  index.ts           Re-exports both (exported from packages/shared/src/index.ts)

apps/game-server/src/games/<slug>/
  <Pascal>Module.ts  The GameModule implementation and its factory
                     (add more files here: scoring.ts, rules.ts, ...)
apps/game-server/test/<slug>.test.ts

apps/web/games/<slug>/
  <slug>-view.tsx    Default-exported game view (add components, hooks, a store here)
apps/web/public/games/<slug>.svg    Catalogue thumbnail
apps/web/public/games/<slug>/       Optional: the game's images and sounds (counted in its 5 MB budget)
```

The starter templates live at the same places under `_template` (`packages/shared/src/games/_template/`, `apps/game-server/src/games/_template/`, `apps/web/games/_template/`, `apps/game-server/test/template-game.test.ts`, `apps/web/public/games/_template.svg`). They compile, lint and run their tests with the rest of the repo, but they are not registered, so the template is never playable. Don't edit them for your game; copy them with the generator.

> The two existing games predate this layout: Co-op Jigsaw keeps its shared code in `packages/shared/src/schemas/jigsaw*.ts` and `packages/jigsaw-core`, and Click Race in `packages/shared/src/schemas/click-race.ts`. New games use `packages/shared/src/games/<slug>/`.

## The generator: `pnpm new-game`

```powershell
pnpm new-game <slug> "<Name>" [--dry-run]
```

- `slug`: lowercase letters, digits and single hyphens, starting with a letter, at most 40 characters. It's the `Game.slug`, the URL (`/games/<slug>`) and the prefix of every event.
- `Name`: what players see, 1–40 characters.
- `--dry-run` lists what would be created and changed, and writes nothing.

It copies the templates, renaming every token (`template-game` → slug, `TemplateGame` → PascalCase, `templateGame` → camelCase, `TEMPLATE_GAME` → CONSTANT_CASE, `Template Game` → name), drops the template-only comments, and inserts one entry at each `// pnpm new-game: ... go above this line` marker:

| File | What is added |
| --- | --- |
| `packages/shared/src/index.ts` | `export * from "./games/<slug>/index.ts";` |
| `packages/shared/src/schemas/room.ts` | the settings schema import and its `gameSettingsSchemas` entry |
| `apps/game-server/src/games/registry.ts` | the factory import and its registry entry |
| `apps/web/games/registry.ts` | a lazy-loaded view entry |
| `apps/web/games/catalog.ts` | a placeholder `GAME_RULES` line |
| `packages/db/prisma/seed.ts` | a `Game` row with `enabled: false` |

It refuses to run if the slug is reserved, already a folder, or already in a registry, and it writes nothing in that case. It never touches git, the database or any account. Keep the marker comments: the next contributor's generator needs them.

To undo a generated game before you commit, delete the five generated paths and revert the six registry files.

## Registering a game

The generator does all of this; here is what each piece means.

**1. The `Game` row** (`packages/db/prisma/seed.ts`). The catalogue reads the `Game` table:

```ts
{
  slug: "word-chain",          // unique, matches both registries
  name: "Word Chain",
  description: "One or two sentences for the game page.",
  thumbnail: "/games/word-chain.svg", // served from apps/web/public/games/
  minPlayers: 2,               // Start stays disabled until this many are online
  maxPlayers: 8,               // joins are refused when the room is full
  enabled: false,              // false = "Coming soon" card, rooms can't be created
},
```

Commit it with `enabled: false`. To play locally, set `enabled: true` and run `pnpm db:seed` **only against your own development database**; the seed upserts by slug, so it is safe to re-run. The maintainer enables the game in production.

**2. The settings schema** (`packages/shared/src/schemas/room.ts` → `gameSettingsSchemas`). `POST /api/rooms` and the game server parse the room's settings with this schema. A slug missing from it gets "That game can't be played yet".

**3. The server registry** (`apps/game-server/src/games/registry.ts`). Maps the slug to a factory; `RoomManager` calls it on `game:start` to get a fresh module for each game played. `RoomManager` never imports a game directly.

**4. The client registry** (`apps/web/games/registry.ts`). Maps the slug to a view loaded with `next/dynamic` and `ssr: false`, so a game's code is downloaded only when a room actually plays it:

```ts
"word-chain": dynamic(() => import("./word-chain/word-chain-view"), {
  ssr: false,
  loading: GameLoading,
}),
```

**5. Catalogue extras** (`apps/web/games/catalog.ts`). `GAME_RULES[slug]` is the one-line rules text the lobby shows in its Settings card. `GAME_BADGES[slug]` adds a badge to the catalogue card; `HIDDEN_GAMES` hides a game from the catalogue entirely.

## The contracts

### Server: `GameModule` (`apps/game-server/src/games/GameModule.ts`)

```ts
export interface GameModule<Settings = unknown, State = unknown> {
  /** Matches Game.slug, e.g. "jigsaw". */
  readonly slug: string;
  /** Event names this game listens for (e.g. "piece:grab"); the platform routes them here. */
  readonly events: readonly string[];

  onInit(ctx: GameContext<Settings>): void;                  // host pressed Start
  onJoin(ctx: GameContext<Settings>, userId: string): void;  // late join, reconnect or game:sync
  onEvent(ctx: GameContext<Settings>, userId: string, event: string, payload: unknown): void;
  onLeave(ctx: GameContext<Settings>, userId: string): void; // left or timed out
  onDisconnect?(ctx: GameContext<Settings>, userId: string): void; // last tab dropped
  validateSettings?(settings: unknown): string | null;       // why Start must be refused
  getState(): State;
  dispose(): void;                                           // stop every timer
}
```

What the platform hands your module:

```ts
export interface GameContext<Settings> {
  readonly roomCode: string;
  readonly settings: Settings;
  players(): GamePlayer[];  // { id, name, image, online }, in join order
  broadcast(event: string, payload: unknown, options?: { except?: string; volatile?: boolean }): void;
  sendTo(userId: string, event: string, payload: unknown): void;
  endGame(scores: FinalScore[], extra?: GameOverExtra): void;
}
```

Rules for modules:

- Keep all state in the instance. One instance per game played; `dispose()` is called once it's over or the room closes.
- `events` is an allow-list: the platform drops any other event name before it reaches you.
- Every `payload` is untrusted. Parse it with your Zod schema and ignore it if it fails.
- Rate-limit fast inputs with `RateLimiter` from `apps/game-server/src/lib/rate-limit.ts`.
- Use `volatile: true` for high-frequency, droppable updates (live drags), never for state changes.
- Don't call `setTimeout`/`setInterval` without clearing them in `dispose()`.
- Don't import Prisma or write to the database. The platform saves results.

### Client: the game view (`apps/web/games/types.ts`)

```ts
export type GameViewProps = {
  youId: string;
  hostId: string;
  players: RoomPlayerState[];         // live, from room:state, in join order
  settings: Record<string, unknown>;  // parse with your settings schema
  channel: GameChannel;
};

export type GameChannel = {
  send: (event: string, payload?: unknown) => void;
  on: (event: string, handler: (payload: unknown) => void) => () => void; // returns unsubscribe
  sync: () => Promise<AckResponse>;   // ask the server to resend your state (game:sync)
};
```

The view is the default export of `<slug>-view.tsx`, a client component. It draws state the server sent and sends inputs; it never computes points. Parse server payloads with your schema too, so a bad message is ignored instead of crashing the board (the platform wraps the game in an error boundary as a last resort).

### Events

Name every event `<slug>:<verb>` (`word-chain:guess`, `word-chain:state`). Platform event names (`room:*`, `player:*`, `game:*`, `chat:message`, `reaction`) are reserved and never reach your module. Keep the names in `events.ts`:

```ts
export const WordChainEvents = {
  Guess: "word-chain:guess", // client → server
  State: "word-chain:state", // server → client
} as const;
export const WORD_CHAIN_CLIENT_EVENTS = [WordChainEvents.Guess] as const;
```

## Event lifecycle

```mermaid
sequenceDiagram
  participant H as Host browser
  participant P as Player browser
  participant S as Game server (RoomManager)
  participant G as Your GameModule
  participant DB as Neon

  H->>S: game:start
  S->>G: validateSettings(settings)?
  S->>DB: room → PLAYING (one write)
  S-->>H: room:state (status PLAYING)
  S-->>P: room:state (status PLAYING)
  S->>G: onInit(ctx)
  G-->>H: broadcast "<slug>:state"
  G-->>P: broadcast "<slug>:state"
  Note over H,P: Each view mounts and calls channel.sync()
  P->>S: game:sync
  S->>G: onJoin(ctx, userId)
  G-->>P: sendTo "<slug>:state"
  P->>S: "<slug>:guess" { ... }
  S->>G: onEvent(ctx, userId, event, payload)
  G-->>H: broadcast updates
  G-->>P: broadcast updates
  G->>S: ctx.endGame(scores, extra)
  S->>G: dispose()
  S-->>H: game:over + room:state (results)
  S-->>P: game:over + room:state (results)
  S->>DB: results in one transaction
  H->>S: game:again (Play again)
  S-->>H: room:state (lobby)
  S-->>P: room:state (lobby)
```

**Late join, refresh and reconnect.** A player who opens the room mid-game, refreshes, or reconnects within 60 seconds sends `room:join`; the platform calls `onJoin(ctx, userId)` and the view's `channel.sync()` calls it again on mount. `onJoin` can run several times for one player, so it must be idempotent: add the player if new, then `sendTo` the **full** state. Never rely on a player having seen earlier deltas.

**Disconnect and leave.** When a player's last tab drops, `onDisconnect` (optional) lets you release anything they hold; their seat is kept for 60 seconds. If they don't come back, or they press Leave, `onLeave` runs. Their score is still saved at game over, so keep their entry.

**Game server restart.** Live state is never saved, so a restart mid-game sends the room back to the lobby with a notice. Don't try to persist your state to work around this.

## Settings

Your settings schema must fill in a default for every field, because rooms are created with `settings: {}`:

```ts
export const wordChainSettingsSchema = z.object({
  roundSeconds: z.number().int().min(10).max(300).default(60),
  rounds: z.number().int().min(1).max(10).default(3),
});
```

- `POST /api/rooms` parses `{}` with it and stores the result on the `Room`.
- The host's changes arrive as `room:settings` and are parsed with the same schema on the game server.
- `onInit` gets them as `ctx.settings`. Parse again (`schema.parse(ctx.settings)`) if you want the types and defaults guaranteed.
- `validateSettings` (optional) returns a reason to refuse Start, for combinations the schema can't express.

> **Current limit:** the lobby has no settings-panel slot yet. `apps/web/components/room/lobby.tsx` only renders the jigsaw panel, so a new game plays with its defaults and the lobby shows its `GAME_RULES` line. Adding the slot is a planned platform change; don't edit `lobby.tsx` inside a game PR.

## Scoring and persistence

The server decides every point. When the game ends, call `ctx.endGame` once:

```ts
ctx.endGame(
  players.map((p) => ({
    userId: p.userId,
    score: p.score,   // in-game points; negative values are clamped to 0
    placed: 0,        // only meaningful for placement games; use 0
    bestStreak: 0,    // optional
    badges: [],       // optional; ids from packages/shared/src/badges.ts only
  })),
);
```

The platform then, in this order: disposes your module, emits `game:over` with each player's name and avatar (including players who left), shows the shared results screen ranked by score, and writes one idempotent transaction: a `GameResult` row per player, the `RoomPlayer` score, `User.totalPoints += score`, and the room back to `LOBBY` for Play again. Later calls to `endGame` are ignored. Include every player who scored, including leavers.

Never write to the database from a game, and never send per-move state anywhere but players' sockets.

## The dock and the video call

You don't need to do anything: the call, chat and reactions keep working through the lobby, the game and the results screen.

To keep the board usable with the floating bubble:

- Mark HUD elements near a corner (timer, scoreboard) with `data-dock-avoid`. The bubble slides clear of them:

  ```tsx
  <section aria-label="Scoreboard" data-dock-avoid>…</section>
  ```

- Don't put essential controls in the bottom-right corner, where the bubble starts.
- Don't bind the dock's shortcut keys: **M** (mic), **V** (camera), **C** (chat) and **Esc**. Ignore key presses while focus is in an input or textarea.
- The page reserves bottom space for the bubble on phones; make the board scroll or scale rather than assuming the full viewport height.

## Performance budget for new games

PlayRoom runs on free tiers and on friends' phones, so every game stays inside these limits. `pnpm check:budgets` checks the client and asset limits, and the **Game budgets** GitHub Actions workflow (`.github/workflows/game-budgets.yml`) runs it on every pull request; a PR over budget fails.

| Area | Budget | Checked by |
| --- | --- | --- |
| **Client** | Each game is lazy-loaded by slug through `apps/web/games/registry.ts` (`next/dynamic`, `ssr: false`) | Review |
| | The game's own JS (its folder plus npm packages the platform doesn't already ship) under **300 KB gzipped** | `pnpm check:budgets` |
| | No game code in the shared/platform bundle: platform files never import `apps/web/games/<slug>/` | `pnpm check:budgets` |
| **Assets** | Under **5 MB per game** in total: `apps/web/public/games/<slug>/` plus the thumbnail | `pnpm check:budgets` |
| | Images as compressed WebP or JPEG (SVG for drawings), each under **500 KB** (posters included) | `pnpm check:budgets` (PNG/GIF warn) |
| | Sounds as short OGG or MP3, each under **100 KB** | `pnpm check:budgets` (WAV warns) |
| | No video files | `pnpm check:budgets` |
| **Server** | Game state per room under **2 MB** (`JSON.stringify(getState())`) | Your unit test |
| | No tick loop faster than **20 per second** (`setInterval` of 50 ms or more); prefer event-driven updates | Review |
| | No heavy server dependencies (physics engines, AI/ML models, large word lists) without maintainer approval | Review |
| | Every timer and all state cleaned up in `dispose()`, which runs at game over and on room close | Your unit test, review |
| **Database** | Written only at game end, by the platform; no per-move writes, and games never import `@playroom/db` | Review |

Run it locally before you push:

```powershell
pnpm check:budgets
```

```text
game          client JS (gzip)            assets                result
click-race    1.4 KB / 300.0 KB           0.00 MB / 5.00 MB     ok
jigsaw        122.5 KB / 300.0 KB         1.01 MB / 5.00 MB     ok
_template     1.0 KB / 300.0 KB           0.00 MB / 5.00 MB     ok
```

How the client number is measured: the script bundles the game's view with esbuild (minified, gzipped), leaving out platform code from `apps/web` and the npm packages every room page already loads (React, Next.js, zod, lucide-react, sonner, zustand, framer-motion, the shadcn/Base UI components and `@playroom/shared`; the list is `PLATFORM_PACKAGES` in `scripts/check-game-budgets.mjs`). Everything else the game imports, such as a canvas or physics library, counts. Before reaching for a big library, check whether a small one or plain code does the job.

Keeping server state small: store only what the rules need (ids, positions, scores), send deltas for frequent changes and the full snapshot only from `onJoin`, and use `volatile` broadcasts for live drags. The generated test includes a state-size check; keep it and grow the scenario as your game grows.

## Testing

### Unit tests (Vitest)

Test the rules without a socket. The generated `apps/game-server/test/<slug>.test.ts` uses a fake `GameContext` that records what the module sends:

```ts
function fakeContext(settings = {}) {
  const sent: { event: string; payload: unknown; to?: string }[] = [];
  const ended: FinalScore[][] = [];
  const ctx: GameContext<WordChainSettings> = {
    roomCode: "ABCDEF",
    settings: { roundSeconds: 60, rounds: 3, ...settings },
    players: () => players,
    broadcast: (event, payload) => sent.push({ event, payload }),
    sendTo: (to, event, payload) => sent.push({ event, payload, to }),
    endGame: (scores) => ended.push(scores),
  };
  return { ctx, sent, ended };
}
```

Cover at least: a valid input scores, an invalid payload or unknown event changes nothing, rate limits hold, `onJoin` sends the full state, and the game ends with every player's score. Inject the clock (`constructor(now = Date.now)`) or use `vi.useFakeTimers()` for timed games. Pure helpers (scoring tables, word checks) deserve their own small tests.

Run them with `pnpm test` (or `pnpm --filter @playroom/game-server test`). Web-side pure logic can have `*.test.ts` files in `apps/web` too.

### Two-browser manual test

Use two browsers (or a normal and a private window) signed in with two Google accounts that are test users, with `pnpm dev` running and your game enabled in your own dev database:

- [ ] Player A creates a room from `/games/<slug>`; player B joins with the code and with the invite link.
- [ ] Ready toggles and host Start work; Start is refused below `minPlayers`.
- [ ] Both boards show the same state; inputs from both players appear on both screens.
- [ ] Spamming inputs doesn't break anything (rate limit) and DevTools-sent fake payloads are ignored.
- [ ] Refresh B mid-game: B returns to the same game with the full, correct state.
- [ ] Close B's tab, reopen within 60 s: same seat. Leave with B: A keeps playing and B's score still shows at the end.
- [ ] The game ends on its own; the results screen ranks both players; Play again returns to the lobby and a second round works.
- [ ] Profile shows the game and the points were added once.
- [ ] Video, mic and chat keep working through lobby, game and results; the bubble doesn't cover the HUD.
- [ ] Phone-sized screen (DevTools device mode, 375 × 812): the board is usable with touch.
- [ ] Server log shows no errors and no unexpected DB writes during play.

## Definition of done for a new game

- [ ] Created with `pnpm new-game`; files only in the game's own folders, plus the generated registry lines.
- [ ] Settings schema has a default for every field; all payloads (both directions) have Zod schemas.
- [ ] Events are prefixed with the slug; `events` lists only client-sent events.
- [ ] The server decides every outcome and point; the client sends inputs only.
- [ ] Fast inputs are rate-limited; invalid payloads are ignored.
- [ ] `onJoin` is idempotent and sends the full state; late join, refresh and reconnect work.
- [ ] Every timer is cleared in `dispose()`; `endGame` is called exactly once with every player.
- [ ] No database access and no new env vars in the game; no paid services.
- [ ] Vitest tests for the rules pass.
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` and `pnpm check:budgets` pass.
- [ ] Within the [performance budget](#performance-budget-for-new-games): client JS under 300 KB gzipped, assets under 5 MB, state under 2 MB, no tick loop faster than 20 per second, no heavy server dependency without approval.
- [ ] The two-browser checklist above passes, including a phone-sized screen.
- [ ] Real thumbnail (400 × 240), description, `minPlayers`/`maxPlayers` and a `GAME_RULES` line.
- [ ] Seed row committed with `enabled: false`.
- [ ] PR has screenshots or a short video and follows the template.

## Walkthrough: Click Race, the minimal real game

Click Race was the platform's first game (Milestone 6): a 30-second round where every tap is a point. It is **retired** since Milestone 11 (disabled in the seed and listed in `HIDDEN_GAMES`), but its code is intact and is the smallest complete example in the repo. The template game is modelled on it.

| Piece | File | What it shows |
| --- | --- | --- |
| Shared | `packages/shared/src/schemas/click-race.ts` | Constants, `ClickRaceEvents` (`click-race:click`, `click-race:state`), an empty settings schema, a payload schema that accepts nothing, the state schema |
| Server | `apps/game-server/src/games/click-race/ClickRaceGame.ts` | A ~100-line `GameModule` |
| Web | `apps/web/games/click-race/click-race-game.tsx` | A ~125-line view |
| Registries | `packages/shared/src/schemas/room.ts`, `apps/game-server/src/games/registry.ts`, `apps/web/games/registry.ts` | One line each |
| Catalogue | `packages/db/prisma/seed.ts`, `apps/web/games/catalog.ts` | Seed row, `HIDDEN_GAMES`, `GAME_BADGES` ("Test"), `GAME_RULES` |

How it works, step by step:

1. **Start.** `onInit` adds a score entry for every seated player, sets `endsAt`, starts a 30-second round timer and a broadcast interval (10 per second), and broadcasts the first state.
2. **Input.** The view's big button calls `channel.send(ClickRaceEvents.Click)`. On the server, `onEvent` ignores anything that isn't `click-race:click`, parses the (empty) payload, checks the round is still running and that the player is under 15 clicks in the last second, then adds 1 and marks the state dirty.
3. **Updates.** The interval broadcasts the state only when something changed, so a busy room sends at most 10 updates a second. The state carries `remainingMs`, not a clock time, so device clocks don't matter.
4. **Late join and refresh.** `onJoin` adds the player if needed and `sendTo`s the full state. The view calls `channel.sync()` when it mounts.
5. **End.** The round timer calls `finish`: `dispose()` stops the timers, a last state goes out, and `ctx.endGame` sends every entry with `placed: 0`. The platform does the rest: results screen, saving, Play again.

To play it locally on your own dev database: set its seed row to `enabled: true`, run `pnpm db:seed`, and open http://localhost:3000/games/click-race directly (it stays hidden from the catalogue).

## Known platform limits

From the reusability audit; each is a platform follow-up, not something to work around inside a game PR:

1. No settings-panel slot in the lobby (`lobby.tsx` is jigsaw-only), so new games play with default settings.
2. The read-only settings summary (`components/room/settings-summary.tsx`) is jigsaw-only; other games show their `GAME_RULES` line.
3. The results screen has no per-game extras slot; `game:over` only carries jigsaw-specific extras (`placedBy`, `jigsaw`).
4. Badges are a fixed list (`packages/shared/src/badges.ts`); a new badge needs a platform PR.
5. Photo uploads (Cloudinary) are wired for the jigsaw only.

If your game needs one of these, open a **Feature request** issue first so the platform change gets its own PR.
