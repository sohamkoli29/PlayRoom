# Deploy-readiness check report (after Milestone 11)

Date: 7 Dec 2026. Milestone 12 (Oracle) was not started.

## 1. What was built

- **Production build and start verified.** Ran Render's exact build command from the repo root and Vercel's build from `apps/web` with an unreachable `DATABASE_URL` (proves no DB access at build time). Started both apps in production mode against a local Postgres: game server with `RENDER=true PORT=10000`, web with `next start`. Pages, sign-in-gated pages, `/dev/jigsaw` 404, OG image and a scripted socket `room:join` all worked. Nothing broke, so no build fixes were needed.
- **`/health` never touches Neon.** Hit it repeatedly: zero database connections opened. It now also sends `Cache-Control: no-store`, with a comment that it must stay DB-free.
- **Idle Prisma connections close.** The shared Prisma client (`packages/db`, used by both apps) now sets the pool explicitly: `max: 5`, `idleTimeoutMillis: 10_000`, `connectionTimeoutMillis: 15_000` (Neon wake-up). Measured: after a room join, 2 connections were open at 6 s and 0 at 13 s; the web app also dropped back to 0.
- **render.yaml:** added `region: singapore` (matches Neon). Already correct: free plan, `NODE_VERSION=22` (plus `.nvmrc` 22 and `engines` 22.x), corepack + `pnpm install --frozen-lockfile` + turbo build of the game server, `cd apps/game-server && node dist/index.js`, `/health`, all six env keys without values, no `PORT`.
- **Vercel:** new `apps/web/vercel.json` with `regions: ["sin1"]` and a build command that runs `prisma generate` explicitly before `next build`. `next.config.ts` already transpiles `@playroom/db`, `@playroom/shared`, `@playroom/jigsaw-core`, and now fails a Vercel build if `NEXT_PUBLIC_GAME_SERVER_URL` or `NEXT_PUBLIC_LIVEKIT_URL` is missing (so the localhost fallback can never ship).
- **CLIENT_ORIGIN:** already split on commas; parsing moved to `src/lib/origins.ts`, which trims spaces and trailing slashes, drops empty entries and duplicates, and refuses anything that isn't a bare http(s) origin. On Render (`RENDER` env set) the server refuses to start without `CLIENT_ORIGIN`. 3 new unit tests.
- **Neon region:** read from the host of `DATABASE_URL` in both `.env` files without printing it: `ap-southeast-1` = Singapore. So Render `singapore` and Vercel `sin1` both sit next to it.
- **DEPLOY.md** rewritten as one ordered checklist: local check → Neon → Render → Vercel → wiring → Google → UptimeRobot → smoke test, plus troubleshooting and a localhost list.

## 2. Files created or changed

- `render.yaml` (changed)
- `apps/web/vercel.json` (new)
- `apps/web/next.config.ts` (changed)
- `apps/web/.env.example` (changed: comment)
- `apps/game-server/src/env.ts` (changed)
- `apps/game-server/src/lib/origins.ts` (new)
- `apps/game-server/test/origins.test.ts` (new)
- `apps/game-server/src/index.ts` (changed)
- `apps/game-server/.env.example` (changed: comments)
- `packages/db/src/client.ts` (changed)
- `DEPLOY.md` (rewritten)
- `docs/milestones/deploy-check-report.md` (new, this file)

## 3. Manual steps for you

Everything is in `DEPLOY.md`, in order. In short:

1. Run the step 0 checks on Windows, then commit and push.
2. Neon: `pnpm db:push` and `pnpm db:seed`; copy the pooled string.
3. Render (new account): New → Blueprint; fill `GAME_SERVER_SECRET`, `DATABASE_URL`, `CLIENT_ORIGIN`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
4. Vercel: root `apps/web`; add the 12 app variables plus `ENABLE_EXPERIMENTAL_COREPACK=1`.
5. Fix `CLIENT_ORIGIN` / `NEXT_PUBLIC_GAME_SERVER_URL` if either URL changed.
6. Google OAuth: add the Vercel origin and `/api/auth/callback/google` redirect; add friends as test users.
7. UptimeRobot: HTTP(s) monitor on `https://<render-url>/health` every 5 minutes.
8. Run the smoke test in step 7.

## 4. How to test it yourself

Before deploying, in PowerShell from the repo root:

```powershell
pnpm install
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Then in two windows:

```powershell
cd apps/game-server; node dist/index.js
```

```powershell
pnpm --filter @playroom/web start
```

Open http://localhost:4000/health and http://localhost:3000, sign in, create a room. In the game server window the first line should read `listening on port 4000`. After deploying, follow `DEPLOY.md` step 7.

Results here (cloud container, Linux, Node 22.23): typecheck, lint, tests (web 20, game server 60, jigsaw-core 181) and build all passed. These weren't run on Windows in this thread.

## 5. Suggested commit message

```
chore(deploy): production readiness for Vercel + Render

- pin Render to Singapore; Vercel functions to sin1 with explicit prisma generate
- fail Vercel builds without NEXT_PUBLIC_GAME_SERVER_URL / NEXT_PUBLIC_LIVEKIT_URL
- validate comma-separated CLIENT_ORIGIN; require it on Render
- close idle Prisma connections after 10 s; keep /health DB-free
- rewrite DEPLOY.md as an ordered checklist
```

## 6. Differences from the doc, and why

- **Render region is Singapore, not India.** Render has no India region; Singapore is closest and matches Neon (`ap-southeast-1`). The doc's India plan is Milestone 12 (Oracle).
- **Vercel needs `ENABLE_EXPERIMENTAL_COREPACK=1`.** Not in the doc's env list. Without it Vercel picks pnpm 9 or 10 from the lockfile; with it, it uses the pinned `pnpm@10.14.0`.
- **`DIRECT_URL` isn't set on any host.** The doc lists it for Prisma migrations; it is only used by the Prisma CLI on your PC (`db push`), so neither Render nor Vercel needs it.
- **Game server env list is longer than the doc's.** The doc lists three keys; Render also needs the three `CLOUDINARY_*` keys (decided in M10: the game server deletes temp uploads).
- **Not tested here:** real Google sign-in, LiveKit video and Cloudinary uploads need your accounts; the smoke test in `DEPLOY.md` covers them. Render's `corepack enable` is the documented community approach; if it fails, DEPLOY.md gives the `npm install -g pnpm@10.14.0` fallback.
