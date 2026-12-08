# AGENTS.md: rules for AI coding assistants

This file is for any AI coding tool working in this repo (Claude Code, Cursor, Copilot, Codex, Windsurf, Aider and others), and for the humans driving them. Read it fully before changing anything. If a request conflicts with these rules, stop and say so instead of working around them.

PlayRoom is a free multiplayer games site: a Next.js web app (`apps/web`), a Socket.IO game server (`apps/game-server`) and shared packages (`packages/*`). Background: [README.md](README.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Building a game: [docs/ADDING_A_GAME.md](docs/ADDING_A_GAME.md). Contribution rules: [CONTRIBUTING.md](CONTRIBUTING.md).

## Hard rules (never break these)

1. **Never commit secrets.** Do not write real keys, tokens, passwords or connection strings into any tracked file, test, fixture, log, issue or PR. Secrets live only in `apps/web/.env.local` and `apps/game-server/.env` (git-ignored). When you add an env var, add a placeholder and a comment to the matching `.env.example`. Never print or echo `.env` files.
2. **The server is the authority.** Game state, outcomes and points are decided in the game server's `GameModule`. The client sends inputs only, never scores, placements or results.
3. **Validate every payload with Zod** from `packages/shared`: every socket event and API body, on the receiving side. Treat all client data as untrusted.
4. **No per-move database writes.** Live state stays in game-server memory. Games never import Prisma or `@playroom/db`. The platform writes results once at game over.
5. **Temporary uploads stay temporary.** Uploaded photos never get a database row and are deleted from Cloudinary when the game ends.
6. **Free tier only.** Don't add paid services, services that need a credit card, or anything that keeps a free service awake.
7. **Don't touch accounts or deployments.** Don't create or configure Google Cloud, Neon, Vercel, Render, LiveKit, Cloudinary or GitHub settings. Don't run `pnpm db:push` or `pnpm db:seed` unless the human confirms the database is their own dev database.
8. **Leave git history to the human** unless they ask: don't rewrite history, force-push or delete branches.

## Folder boundaries

When adding or changing a game, **only** edit:

```text
packages/shared/src/games/<slug>/
apps/game-server/src/games/<slug>/
apps/game-server/test/<slug>.test.ts
apps/web/games/<slug>/
apps/web/public/games/<slug>.*
apps/web/public/games/<slug>/
```

plus the one-line registry entries that `pnpm new-game` inserts at the `// pnpm new-game:` markers (`packages/shared/src/index.ts`, `packages/shared/src/schemas/room.ts`, `apps/game-server/src/games/registry.ts`, `apps/web/games/registry.ts`, `apps/web/games/catalog.ts`, `packages/db/prisma/seed.ts`).

**Never edit platform files when adding a game unless the PR says so.** Platform files are everything else, in particular:

- `apps/game-server/src/rooms/`, `src/handlers/`, `src/auth.ts`, `src/index.ts`, `src/games/GameModule.ts`
- `apps/web/components/room/`, `components/dock/`, `components/call/`, `components/ui/`, `apps/web/app/`, `apps/web/lib/`, `apps/web/proxy.ts`, `apps/web/games/types.ts`
- `packages/shared/src/schemas/socket.ts`, `events.ts`, `socket-types.ts`, `badges.ts`, `lobby.ts`
- `packages/db/prisma/schema.prisma`
- Other games' folders, and the `_template` folders (copy them with the generator; don't edit them for one game)

If a game genuinely needs a platform change (for example a lobby settings panel), stop and tell the human: it belongs in a separate PR titled as a platform change.

## How to add a game

```powershell
pnpm new-game <slug> "<Name>"
```

Then implement the rules in `apps/game-server/src/games/<slug>/<Pascal>Module.ts`, the board in `apps/web/games/<slug>/<slug>-view.tsx`, and the schemas in `packages/shared/src/games/<slug>/`. Follow the contract and checklist in [docs/ADDING_A_GAME.md](docs/ADDING_A_GAME.md). Keep the seed row at `enabled: false`.

Checklist for game code:

- Event names are `<slug>:<verb>`; the module's `events` lists only client-sent events.
- Every settings field has a Zod default.
- `onJoin` is idempotent and sends the full state (late join, refresh, reconnect).
- Fast inputs are rate-limited (`apps/game-server/src/lib/rate-limit.ts`).
- Every timer is cleared in `dispose()`; `ctx.endGame` is called once, with every player.
- The view parses server payloads with the shared schemas and never computes points.
- HUD elements near corners have `data-dock-avoid`; don't bind keys M, V, C or Esc.

## Performance budget for new games

Stay inside these limits; `pnpm check:budgets` and the **Game budgets** CI check fail the PR otherwise. Details: [docs/ADDING_A_GAME.md](docs/ADDING_A_GAME.md#performance-budget-for-new-games).

- **Client:** load the game only through its lazy entry in `apps/web/games/registry.ts`. The game's own JS (its folder plus npm packages the platform doesn't already ship) stays under **300 KB gzipped**. Never import a game folder from platform code.
- **Assets:** under **5 MB per game** in total, in `apps/web/public/games/<slug>/` plus the thumbnail. Images are compressed WebP or JPEG (SVG for drawings), each under **500 KB**, posters included. Sounds are short OGG or MP3, each under **100 KB**. No video files.
- **Server:** game state per room under **2 MB** (keep the state-size test the generator creates). No tick loop faster than **20 per second**. No heavy server dependencies (physics, AI/ML, large data files) without the maintainer's approval: ask the human first. Clear every timer and drop all state in `dispose()`, which runs at game over and on room close.
- **Database:** written only at game end, by the platform. No per-move writes.

Before adding any npm dependency to a game, say what it is and its gzipped size, and prefer plain code or a smaller package.

## Code style

- TypeScript strict; no `any` (use `unknown` and parse). Imports between workspace TS files use `.ts` extensions in `packages/*` and `apps/game-server`.
- Use existing shadcn/ui components from `apps/web/components/ui/` before custom UI.
- Small files that match the existing layout; comment only non-obvious logic.
- Pure logic gets Vitest tests (`apps/game-server/test/`, `packages/*/test/`, `apps/web/**/*.test.ts`).
- Next.js here is version 16 and differs from older versions: see `apps/web/AGENTS.md` and the docs in `apps/web/node_modules/next/dist/docs/` before writing Next.js code.

## Commands to run before opening a PR

Run all five from the repo root and fix every error before you say the work is done:

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm check:budgets
```

`pnpm ci:check` runs all five in one go, the same checks the CI workflow runs on every PR (see "CI and deployments" in [CONTRIBUTING.md](CONTRIBUTING.md)). PR titles must be Conventional Commits too (`feat(<slug>): …`, `game(<slug>): …`); a CI check enforces it.

Then do the two-browser manual test in [docs/ADDING_A_GAME.md](docs/ADDING_A_GAME.md#two-browser-manual-test) for anything players see. If a check can't run (for example no dev keys), say exactly which one and why; don't claim it passed.

Other useful commands: `pnpm dev` (web :3000 + game server :4000), `pnpm new-game <slug> "<Name>" --dry-run`, `pnpm --filter @playroom/game-server test`.

## Commits and PRs

- Branches: `feat/`, `fix/`, `game/<slug>`, `docs/`.
- Conventional commits: `feat(<slug>): add round timer`.
- One game or one feature per PR; fill in `.github/PULL_REQUEST_TEMPLATE.md`; include screenshots or a short video for UI changes.
- In the PR description, list every file outside the game's own folders that changed, and why.
