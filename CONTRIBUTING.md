# Contributing to PlayRoom

Thanks for helping. PlayRoom is a small project for friends, so the rules are short but strict: they keep the site free to run, fair to play and easy to review.

If you use an AI coding assistant, point it at [AGENTS.md](AGENTS.md) first. It holds the same rules in a form tools follow.

## Local setup

1. Install **Node.js 22** (the version in `.nvmrc`) and enable pnpm through corepack:

   ```powershell
   corepack enable
   pnpm install
   ```

2. Create your env files from the examples:

   ```powershell
   Copy-Item apps/web/.env.example apps/web/.env.local
   Copy-Item apps/game-server/.env.example apps/game-server/.env
   ```

3. **Ask the maintainer for development keys** (database, Google sign-in, game-server secret, and LiveKit or Cloudinary if your change needs them). Put them only in `apps/web/.env.local` and `apps/game-server/.env`. Both files are git-ignored. Never paste keys into code, issues, PRs, chat or screenshots. Google sign-in is in testing mode, so the maintainer also has to add your Google account as a test user.

4. Run both apps:

   ```powershell
   pnpm dev
   ```

   Web: http://localhost:3000 · Game server: http://localhost:4000/health

   Only run `pnpm db:push` or `pnpm db:seed` if the maintainer says your keys point at your own database. A shared development database is changed for everyone.

## Branches

Branch from `main` and name the branch by its kind:

| Prefix | For | Example |
| --- | --- | --- |
| `feat/` | A platform feature | `feat/lobby-settings-slot` |
| `fix/` | A bug fix | `fix/dock-drag-on-safari` |
| `game/<slug>` | A new game, or work inside one game | `game/word-chain` |
| `docs/` | Documentation only | `docs/adding-a-game-typos` |

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`, in the imperative, under about 72 characters.

```text
feat(word-chain): add round timer and scoring
fix(dock): keep the bubble clear of the scoreboard on phones
docs(contributing): explain branch names
test(jigsaw): cover streak multiplier edge cases
```

Common types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`. Use the game slug or the area (`auth`, `rooms`, `lobby`, `dock`, `game-server`, `db`) as the scope.

## Pull requests

- **One game or one feature per PR.** A new game must not change platform files beyond the registry lines `pnpm new-game` adds. If your game needs a platform change, open a separate PR (or say so clearly in the PR description) so it gets its own review.
- **All checks pass locally** before you open the PR:

  ```powershell
  pnpm typecheck
  pnpm lint
  pnpm test
  pnpm build
  pnpm check:budgets
  ```

  `pnpm check:budgets` enforces the [performance budget for games](docs/ADDING_A_GAME.md#performance-budget-for-new-games); the same check runs in CI on every PR.

- **UI changes include screenshots or a short video**, on desktop and on a phone-sized screen.
- Fill in the PR template checklist. Link the issue if there is one.
- Keep PRs small enough to review in one sitting. Draft PRs are welcome for early feedback.

## Hard rules

These are not style preferences. A PR that breaks one is not merged.

1. **The server is the authority.** The game server holds game state and decides every outcome and point. Clients send inputs (a press, a drag, a guess), never scores, placements or results.
2. **Validate everything from the wire.** Every socket payload and API body is parsed with a Zod schema from `packages/shared`, on the receiving side.
3. **No per-move database writes.** Live state lives in the game server's memory. The database is written only at room and player lifecycle moments (sign-in, room create, join, leave, host handover, game start, game end, room close). Never save board state, moves or timers to Neon.
4. **Temporary uploads stay temporary.** Uploaded photos never get a database row and are deleted from Cloudinary when the game ends (the game server also sweeps anything older than 6 hours).
5. **Free tier only.** No paid services, no features that need a credit card, nothing that keeps a free service awake (for example, never ping Neon).
6. **No secrets in git.** Only `.env.example` files with placeholders are committed. If you add an env var, add a placeholder and a comment to the matching `.env.example`.

## Code style

- TypeScript in strict mode everywhere. No `any`; use `unknown` and parse it.
- Small, readable files that follow the existing folder layout (see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).
- Use the existing shadcn/ui components in `apps/web/components/ui/` before writing custom UI.
- Comment only where the logic isn't obvious: why, not what.
- Game events are prefixed with the game slug (`word-chain:guess`).
- Put pure game logic (scoring, rules) in functions or classes you can test with Vitest without a socket.
- ESLint is the formatter of record; `pnpm lint` must be clean.

## Review process

1. Open the PR (draft first if you want early feedback) and fill in the template.
2. The maintainer reviews platform folders (see `.github/CODEOWNERS`). For a new game, review focuses on the hard rules, payload validation and the [definition of done](docs/ADDING_A_GAME.md#definition-of-done-for-a-new-game).
3. Address comments with new commits; don't force-push over a review in progress.
4. The maintainer merges and deploys. Contributors don't change Vercel, Render, Neon, LiveKit, Cloudinary or Google Cloud settings.
5. A new game is merged with `enabled: false` in the seed. The maintainer turns it on in production after a test session with friends.

## Reporting bugs and ideas

Use the issue forms: **Bug report**, **Game proposal** or **Feature request**. For security problems, don't open an issue: follow [SECURITY.md](SECURITY.md).

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).
