# Contributor kit report (docs + new-game template)

Date: 2026-12-08. Scope: documentation and a starter template only. No behaviour changes to existing games or platform code; the only edits to existing source files are comment markers, one `export` line for the template and one root script.

## 1. Reusability audit (Part A)

**Game-agnostic already:** auth and sign-in (`apps/web/lib/auth.ts`, `proxy.ts`); room create/join by code and invite links (`apps/web/lib/rooms.ts`, `app/room/[code]/page.tsx`); presence, reconnection, host handover and room close (`apps/game-server/src/rooms/RoomManager.ts`); ready and host start (`packages/shared/src/lobby.ts`); chat and reactions; the communication dock (`apps/web/components/dock/*`, games opt in with `data-dock-avoid`); the server and client game registries; game-over persistence (`apps/game-server/src/rooms/room-db.ts` `saveGameResults`: idempotent, `totalPoints += score`); the `Game` table and seed.

**Game-specific code in platform files (follow-ups, not fixed here):**

| # | File:lines | Leak | Suggested fix |
| --- | --- | --- | --- |
| 1 | `apps/web/components/room/lobby.tsx:8-11, 24-26, 229-243, 264-288` | Jigsaw settings panel, viewer and `unplayableReason` hardcoded; no settings-panel slot | Add `SettingsPanel`, `SettingsView`, `unplayableReason` to each client registry entry |
| 2 | `apps/web/components/room/settings-summary.tsx:1-37` | Only summarises jigsaw settings | Per-game `summarize(settings)` in the registry |
| 3 | `apps/web/components/room/results-screen.tsx:41-43, 68-104`; `packages/shared/src/schemas/socket.ts:137-151`; `apps/game-server/src/games/GameModule.ts:20` | Jigsaw team block and `placedBy`/`jigsaw` fields in `game:over` | Generic `summary` field plus a per-game results-extras component |
| 4 | `apps/game-server/src/rooms/RoomManager.ts:87-98, 228-263, 312-316, 417-418, 523-527, 659-663` | Cloudinary upload lifecycle and "back to first poster" keyed on `settings.image.source === "upload"` | Optional `GameModule` hooks for temporary assets |
| 5 | `packages/shared/src/badges.ts:6-16`; `apps/web/components/badge-icons.tsx:8-14` | Closed badge list, all jigsaw badges | Per-game badge registry |
| 6 | `packages/shared/src/events.ts:25-60` | `JigsawEvents` in the platform events file | Move to `schemas/jigsaw-events.ts` |
| 7 | `packages/shared/src/schemas/room.ts:3-4, 18-21` | Central settings-schema map (a 4th registry) | Acceptable; `pnpm new-game` edits it |
| 8 | `apps/web/app/api/uploads/sign/route.ts:27`; `apps/web/app/profile/page.tsx:30, 59`; `apps/web/lib/sounds.ts:11-20` | `slug !== "jigsaw"` gate, "Puzzles completed" label, jigsaw sound names | `usesPhotoUploads` capability flag; neutral labels |

Click Race still exists (retired in M11: `enabled: false` in the seed and in `HIDDEN_GAMES`, code intact) and is used as the walkthrough example.

## 2. Files

**Created**

- `CONTRIBUTING.md`, `AGENTS.md`, `CLAUDE.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`
- `docs/ADDING_A_GAME.md`, `docs/ARCHITECTURE.md`, `docs/milestones/contributor-kit-report.md`
- `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS`
- `.github/ISSUE_TEMPLATE/bug_report.yml`, `game_proposal.yml`, `feature_request.yml`, `config.yml`
- `scripts/new-game.mjs`
- `packages/shared/src/games/_template/settings.ts`, `events.ts`, `index.ts`
- `apps/game-server/src/games/_template/TemplateGameModule.ts`
- `apps/game-server/test/template-game.test.ts`
- `apps/web/games/_template/template-game-view.tsx`
- `apps/web/public/games/_template.svg`

**Changed**

- `README.md`: new top (intro, screenshot placeholder, features, stack, layout, quick start, docs table); `pnpm new-game` in the scripts table. Later sections unchanged.
- `package.json`: `"new-game": "node scripts/new-game.mjs"`.
- `packages/shared/src/index.ts`: exports the template, plus a marker.
- Marker comments only: `packages/shared/src/schemas/room.ts`, `apps/game-server/src/games/registry.ts`, `apps/web/games/registry.ts`, `apps/web/games/catalog.ts`, `packages/db/prisma/seed.ts`.

## 3. Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (web 2 files, game server 6 files incl. the template's 5 tests, jigsaw-core 5 files) and `pnpm build` all pass.
- Proof: `pnpm new-game party-check "Party Check"` created 7 files and edited 6 registries. With it registered, typecheck and lint passed and the game server ran 7 test files / 70 tests (its copied test included). The generated files had no leftover template tokens. It was then deleted and the 6 registry files restored; their SHA-256 hashes matched the pre-run copies.
- The script refuses existing games (`jigsaw`, `click-race`), invalid slugs (`Bad_Slug`) and reserved slugs, writing nothing.
- Not tested: playing the template game end to end in two browsers (it needs a seed row with `enabled: true` in a database; I didn't seed the shared Neon database).

## 4. Manual steps (maintainer)

- GitHub → Settings → Code security → enable **Private vulnerability reporting**, so the link in `SECURITY.md` and the issue chooser works.
- Create the `game-proposal` label (`bug` and `enhancement` exist by default); issue forms skip labels that don't exist.
- Optionally turn on "Require review from Code Owners" in the `main` branch protection.
- Decide how contributors get dev keys: a separate free Neon project per contributor is safer than sharing yours, since `pnpm db:seed` changes whatever database the keys point at.

## 5. Suggested commit message

```text
docs: add contributor guides, AI agent rules, GitHub templates and pnpm new-game starter
```

## 6. Differences from the project doc

- New games keep shared code in `packages/shared/src/games/<slug>/`. The doc's folder structure has no place for per-game shared code; the jigsaw and Click Race keep theirs in `packages/shared/src/schemas/`.
- The template is exported from `@playroom/shared` (so its server and web halves compile), but not registered anywhere, so it can never be played.
- The CODE_OF_CONDUCT enforcement contact is the maintainer's GitHub handle; no email is published.

## 6b. Addendum (2026-12-09): performance budget for new games

- Section "Performance budget for new games" in `docs/ADDING_A_GAME.md` and `AGENTS.md`; also in CONTRIBUTING, the PR template, the README scripts table and the definition of done.
- `scripts/check-game-budgets.mjs` (`pnpm check:budgets`): esbuild-bundles each registered game view, leaving out platform code and platform npm packages, and fails over 300 KB gzipped. It also fails if a game's assets (`apps/web/public/games/<slug>/` + thumbnail; jigsaw also `public/posters/`) total over 5 MB, an image is over 500 KB, a sound is over 100 KB, a video file appears, or a platform file imports a game folder. The two known jigsaw imports in `lobby.tsx` and `settings-summary.tsx` are allow-listed. `esbuild` 0.28.2 was added as a root dev dependency.
- `.github/workflows/game-budgets.yml` runs it on every PR and push to `main` (no secrets needed).
- The template test now asserts the state stays under 2 MB. The tick-rate, heavy-dependency and per-move-write rules are review items; they can't be checked reliably by static analysis.
- Current numbers: jigsaw 122.5 KB gzipped and 1.01 MB of assets; click-race 1.4 KB; template 1.0 KB.
- Verified: the check fails on a 6 MB folder, a video file, a 200 KB WAV, a platform file importing a game, and a 604 KB gzipped view. A generated game is picked up automatically.
- Commit: `ci(games): add performance budget for new games and a CI size check`

## 7. Open decisions

- **License** (no LICENSE file added): MIT, Apache-2.0, AGPL-3.0, or keep it unlicensed/private (see the thread).
- **Admin page** for enabling games and editing their details, instead of editing `seed.ts` and re-seeding.
