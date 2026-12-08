## What this PR does

<!-- One or two sentences. Link the issue: "Closes #123". -->

## Type

- [ ] New game (`game/<slug>`)
- [ ] Change inside an existing game
- [ ] Platform feature (`feat/`)
- [ ] Bug fix (`fix/`)
- [ ] Docs only (`docs/`)

## Files outside the game's own folders

<!-- New games: list every changed file outside packages/shared/src/games/<slug>/, apps/game-server/src/games/<slug>/,
apps/game-server/test/<slug>.test.ts, apps/web/games/<slug>/ and apps/web/public/games/<slug>.*, and say why.
The registry lines added by `pnpm new-game` are expected. Write "None" if there are none. -->

## Checklist

- [ ] One game or one feature in this PR
- [ ] The PR title is a Conventional Commit (`feat(scope): …`, `fix: …`, `game(<slug>): …`)
- [ ] `pnpm typecheck` passes
- [ ] `pnpm lint` passes
- [ ] `pnpm test` passes (new logic has Vitest tests)
- [ ] `pnpm build` passes
- [ ] `pnpm check:budgets` passes (client JS under 300 KB gzipped, assets under 5 MB, no video)
  (or run all of the above at once with `pnpm ci:check`)
- [ ] Game state stays under 2 MB, no tick loop faster than 20 per second, no heavy server dependency without approval
- [ ] Every socket payload and API body is validated with a Zod schema from `packages/shared`
- [ ] The server decides outcomes and points; the client sends inputs only
- [ ] No per-move database writes; games don't import `@playroom/db`
- [ ] No secrets in code, tests, screenshots or this description; new env vars have placeholders in `.env.example`
- [ ] Free-tier only: no new paid services
- [ ] New game: seed row is `enabled: false`, and the [definition of done](../docs/ADDING_A_GAME.md#definition-of-done-for-a-new-game) is met
- [ ] Two-browser manual test done (for anything players see)

## Screenshots or video

<!-- Required for UI changes: desktop and a phone-sized screen. A short screen recording is ideal for gameplay. -->

## How to test

<!-- Steps a reviewer can follow locally. -->

## Notes for the reviewer

<!-- Anything you're unsure about, trade-offs, follow-ups. If an AI assistant wrote part of this, say which parts you checked by hand. -->
