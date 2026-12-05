# PlayRoom

A free, web-based multiplayer games site. Friends sign in with Google, pick a game, create or join a room by a 6-character code, and play together live with webcam and mic. The first game is a co-op jigsaw puzzle.

## Monorepo layout

```text
apps/
  web/            Next.js (App Router) + Tailwind + shadcn/ui → Vercel
  game-server/    Node + Express (+ Socket.IO from Milestone 4) → Render
packages/
  db/             Prisma schema, seed script and shared Prisma client
  shared/         Socket.IO event names, Zod schemas, shared types
  jigsaw-core/    Seeded puzzle piece generator (Milestone 7)
```

pnpm workspaces + Turborepo. Workspace packages ship TypeScript source that the apps compile directly.

## Prerequisites

- Node.js 20.19+ (22 LTS recommended)
- pnpm via corepack: `corepack enable`
- A Neon Postgres project (free tier)

## Local setup (PowerShell)

1. Install dependencies:

   ```powershell
   pnpm install
   ```

2. Create the env files from the examples:

   ```powershell
   Copy-Item apps/web/.env.example apps/web/.env.local
   Copy-Item apps/game-server/.env.example apps/game-server/.env
   ```

3. In `apps/web/.env.local`, set `DATABASE_URL` (Neon **pooled** connection string, host contains `-pooler`) and `DIRECT_URL` (Neon **direct** connection string). The Prisma CLI in `packages/db` reads these from `apps/web/.env.local`, so they only live in one place for local dev. Other variables can stay as placeholders until their milestone.

4. Set up Google sign-in (see [Google OAuth setup](#google-oauth-setup) below) and put `AUTH_SECRET`, `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` in `apps/web/.env.local`.

5. Create the tables and seed the game catalogue:

   ```powershell
   pnpm db:push
   pnpm db:seed
   ```

6. Run the web app and game server together:

   ```powershell
   pnpm dev
   ```

   - Web: http://localhost:3000 (catalogue at http://localhost:3000/games)
   - Game server health: http://localhost:4000/health

## Google OAuth setup

PlayRoom signs users in with Google through Auth.js v5. Sessions are signed JWT cookies; the `User` and `Account` rows are saved in Neon on first sign-in.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project (for example "PlayRoom").
2. **APIs & Services → OAuth consent screen**: choose **External**, fill in the app name and your email, and leave it in **Testing**. Under **Test users**, add your own Google account and each friend who will play. While in Testing, only these accounts can sign in.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type **Web application**:
   - Authorised JavaScript origins: `http://localhost:3000`
   - Authorised redirect URIs: `http://localhost:3000/api/auth/callback/google`
   - When you deploy (Milestone 6), add the Vercel domain to both lists as well, e.g. `https://your-app.vercel.app` and `https://your-app.vercel.app/api/auth/callback/google`.
4. Copy the **Client ID** into `AUTH_GOOGLE_ID` and the **Client secret** into `AUTH_GOOGLE_SECRET` in `apps/web/.env.local`.
5. Generate `AUTH_SECRET` from `apps/web` (it writes the value into `.env.local`; remove any leftover placeholder `AUTH_SECRET` line):

   ```powershell
   npx auth secret
   ```

6. Restart `pnpm dev` and open http://localhost:3000, then **Get started**.

Every page except `/` and `/login` requires sign-in (enforced in `apps/web/proxy.ts`, Next.js 16's renamed middleware).

## Root scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Web (:3000) and game server (:4000) in watch mode |
| `pnpm build` | Production build of every app |
| `pnpm typecheck` | `tsc --noEmit` across the workspace |
| `pnpm lint` | ESLint across the workspace |
| `pnpm db:generate` | Regenerate the Prisma client (runs automatically before dev/build/typecheck) |
| `pnpm db:push` | Sync `packages/db/prisma/schema.prisma` to Neon |
| `pnpm db:seed` | Insert the default games (idempotent) |
| `pnpm db:studio` | Open Prisma Studio |

## Environment variables

See `apps/web/.env.example` and `apps/game-server/.env.example`. All `.env*` files except the examples are git-ignored. Never commit real keys.

## Data rules

The database stores only durable data (users, rooms, results). Live game state stays in the game server's memory and is never written per move. Uploaded gallery photos never get a database row and are deleted from Cloudinary when the game ends.
