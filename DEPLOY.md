# Deploying PlayRoom

PlayRoom goes live on free plans only:

| Part | Host | Region |
| --- | --- | --- |
| `apps/web` (pages, sign-in, room APIs, socket and LiveKit tokens) | Vercel Hobby | Functions in `sin1` (Singapore), set by `apps/web/vercel.json` |
| `apps/game-server` (Socket.IO, live game state) | Render free web service, from `render.yaml` | `singapore` |
| Database | Neon Free | AWS `ap-southeast-1` (Singapore), read from your `DATABASE_URL` host |
| Video and audio | LiveKit Cloud (Build, free) | picked by LiveKit per player |
| Sign-in | Google OAuth | n/a |
| Temporary gallery photos | Cloudinary Free | n/a |
| Wake-up pings | UptimeRobot Free | n/a |

Work through the steps **in this order**. Each box is one thing to do. Render goes before Vercel because the web app bakes the game server's URL into its JavaScript at build time, and the Vercel build **fails on purpose** if that URL is missing.

Placeholders used below. Replace them with your real values:

- `playroom-xyz.vercel.app`: your Vercel production domain
- `playroom-game-server.onrender.com`: your Render service URL

Secrets go only into the Render and Vercel dashboards and your git-ignored `.env` files. Never into chat, never into a commit.

---

## Step 0. On your PC: check the production build

In PowerShell, from `E:\Projects\Personal\PlayRoom`:

- [ ] Install and check:

  ```powershell
  corepack enable
  pnpm install
  pnpm typecheck
  pnpm lint
  pnpm build
  ```

- [ ] Optional, production mode locally (two PowerShell windows, both from the repo root):

  ```powershell
  cd apps/game-server; node dist/index.js
  ```

  ```powershell
  pnpm --filter @playroom/web start
  ```

  Open <http://localhost:4000/health> (shows `{"ok":true,"uptime":…}`) and <http://localhost:3000>. Stop both with Ctrl+C.

- [ ] Generate two production secrets and keep them in a password manager:

  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
  ```

  That's `AUTH_SECRET` (Vercel only).

  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

  That's `GAME_SERVER_SECRET`. The **same** value goes on Render and Vercel.

- [ ] Commit and push everything to GitHub (both hosts deploy from the `main` branch).

## Step 1. Neon: confirm the region and push the schema

- [ ] **Region.** Neon console → your project → **Settings → General** shows the region. It should say **AWS Asia Pacific 1 (Singapore)**. The connection string's host shows it too: `….ap-southeast-1.aws.neon.tech` is Singapore. Render (`singapore`) and Vercel (`sin1`) are set to match. If yours ever differs, change `region` in `render.yaml` and `regions` in `apps/web/vercel.json` before you create the services: Render's region can't be changed later.
- [ ] **Schema.** With `DATABASE_URL` and `DIRECT_URL` in `apps/web/.env.local` pointing at the database production will use:

  ```powershell
  pnpm db:push
  pnpm db:seed
  ```

  Both are safe to re-run. `db:seed` keeps the game catalogue current (Co-op Jigsaw on, Click Race hidden).

- [ ] **Copy the pooled string.** Neon → **Dashboard → Connect**, with **Connection pooling** on. The host contains `-pooler`. This is `DATABASE_URL` for both Render and Vercel. The direct string (`DIRECT_URL`) is only for the Prisma CLI on your PC; neither host needs it.

Neon scales to zero after 5 minutes without connections. Nothing in production keeps it awake: `/health` never touches the database, and both apps close idle database connections after 10 seconds.

## Step 2. Render: game server (new account)

- [ ] Sign up at <https://render.com> with GitHub and allow access to the PlayRoom repo.
- [ ] **New → Blueprint** → pick the repo → branch `main`. Render reads `render.yaml` and shows one service, `playroom-game-server`, on the **Free** plan in **Singapore**.
- [ ] Render asks for the values marked `sync: false`. Fill them in:

  | Key | Value | Where it comes from |
  | --- | --- | --- |
  | `GAME_SERVER_SECRET` | the hex secret from step 0 | you generated it; must match Vercel exactly |
  | `DATABASE_URL` | Neon **pooled** string | Neon → Connect (step 1) |
  | `CLIENT_ORIGIN` | `https://playroom-xyz.vercel.app,http://localhost:3000` | your Vercel domain. You don't know it yet: use `https://<the project name you'll give Vercel>.vercel.app` now and correct it in step 4 |
  | `CLOUDINARY_CLOUD_NAME` | cloud name | cloudinary.com → **Settings → API Keys**. Same as on Vercel |
  | `CLOUDINARY_API_KEY` | API key | same place |
  | `CLOUDINARY_API_SECRET` | API secret | same place |

  Already set by the Blueprint, don't change: `NODE_VERSION=22`, `SKIP_INSTALL_DEPS=true`. **Don't add `PORT`**: Render sets it and the server reads it.

- [ ] Click **Apply** and wait for the first deploy to show **Live**.

What the Blueprint configures (if you ever create the service by hand, use exactly these):

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Region | Singapore |
| Instance type | Free |
| Root Directory | *(empty: the repo root)* |
| Build Command | `corepack enable && pnpm install --frozen-lockfile && pnpm turbo run build --filter=@playroom/game-server` |
| Start Command | `cd apps/game-server && node dist/index.js` |
| Health Check Path | `/health` |
| Auto-Deploy | After CI Checks Pass (`autoDeployTrigger: checksPass`: a push to `main` deploys only once its GitHub checks pass, see "CI and deployments" in CONTRIBUTING.md) |
| Environment | `NODE_VERSION=22`, `SKIP_INSTALL_DEPS=true`, plus the six keys above |

The build installs the workspace with the pinned `pnpm@10.14.0`, runs `prisma generate`, and bundles the server with `@playroom/shared`, `@playroom/db` and `@playroom/jigsaw-core` into `apps/game-server/dist/index.js`. If it fails at `corepack enable`, replace `corepack enable` in the Build Command with `npm install -g pnpm@10.14.0`.

- [ ] Open `https://playroom-game-server.onrender.com/health`. It shows `{"ok":true,"uptime":…}`. Copy the service URL (top of the service page) for step 3.
- [ ] In **Logs** you should see `listening on port 10000` and `allowing origins: …` with your two origins. If the deploy fails with `env CLIENT_ORIGIN …`, the value is empty, has a path, or has a typo: it must be bare origins like `https://playroom-xyz.vercel.app`, comma-separated.

## Step 3. Vercel: web app

- [ ] <https://vercel.com> → **Add New… → Project** → import the PlayRoom repo.
- [ ] **Configure Project**:

  | Setting | Value |
  | --- | --- |
  | Project Name | the name you used for `CLIENT_ORIGIN` in step 2 (e.g. `playroom-xyz`) |
  | Framework Preset | Next.js (auto-detected) |
  | Root Directory | `apps/web` (click **Edit**) |
  | Build Command | leave the default. `apps/web/vercel.json` sets it to `pnpm --filter @playroom/db db:generate && pnpm run build` |
  | Install Command | leave the default (`pnpm install` for the whole workspace) |
  | Output Directory | leave the default |

  Keep **Include files outside the root directory in the Build Step** on (default). The app compiles `packages/db`, `packages/shared` and `packages/jigsaw-core` from source (`transpilePackages` in `next.config.ts`). The build never connects to the database.

- [ ] **Environment Variables** (tick **Production**, and **Preview** if you want preview builds to work):

  | Key | Value | Where it comes from |
  | --- | --- | --- |
  | `AUTH_SECRET` | base64 secret from step 0 | you generated it |
  | `AUTH_GOOGLE_ID` | OAuth client ID | Google Cloud Console → **APIs & Services → Credentials** (same client as local) |
  | `AUTH_GOOGLE_SECRET` | OAuth client secret | same place |
  | `DATABASE_URL` | Neon **pooled** string | Neon → Connect |
  | `GAME_SERVER_SECRET` | hex secret from step 0 | must match Render exactly |
  | `NEXT_PUBLIC_GAME_SERVER_URL` | `https://playroom-game-server.onrender.com` | Render service URL, no trailing slash. **Required**: the build fails without it |
  | `LIVEKIT_API_KEY` | API key | cloud.livekit.io → your project → **Settings → API Keys** |
  | `LIVEKIT_API_SECRET` | API secret | same place |
  | `NEXT_PUBLIC_LIVEKIT_URL` | `wss://….livekit.cloud` | LiveKit project dashboard (WebSocket URL). **Required**: the build fails without it |
  | `CLOUDINARY_CLOUD_NAME` | cloud name | cloudinary.com → **Settings → API Keys**. Same as on Render |
  | `CLOUDINARY_API_KEY` | API key | same place |
  | `CLOUDINARY_API_SECRET` | API secret | same place |
  | `ENABLE_EXPERIMENTAL_COREPACK` | `1` | not a secret. Makes Vercel install with the pinned `pnpm@10.14.0` |

  Not needed on Vercel: `DIRECT_URL` (Prisma CLI only), `AUTH_URL` and `AUTH_TRUST_HOST` (Auth.js detects the host on Vercel), `PORT`.

- [ ] Click **Deploy**.
- [ ] **Function region.** `apps/web/vercel.json` sets `"regions": ["sin1"]`, next to Neon. Check **Settings → Functions → Function Regions** shows Singapore (`sin1`). Hobby allows one region.
- [ ] **Node.js version.** **Settings → Build and Deployment → Node.js Version** should be **22.x** (from `engines`).
- [ ] Note the production domain under **Settings → Domains** (e.g. `playroom-xyz.vercel.app`).

`NEXT_PUBLIC_*` values are baked in at build time. After changing either one, **redeploy** (Deployments → ⋯ → **Redeploy**).

## Step 4. Wire the two together: CLIENT_ORIGIN ↔ NEXT_PUBLIC_GAME_SERVER_URL

The browser talks to Render directly, so each side must name the other exactly:

| Setting | Lives on | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_GAME_SERVER_URL` | Vercel | `https://playroom-game-server.onrender.com` |
| `CLIENT_ORIGIN` | Render | `https://playroom-xyz.vercel.app,http://localhost:3000` |

- [ ] If the Vercel domain differs from what you typed in step 2: Render → service → **Environment** → edit `CLIENT_ORIGIN` → **Save, rebuild, and deploy**.
- [ ] If the Render URL differs from what you typed in step 3: Vercel → **Settings → Environment Variables** → fix `NEXT_PUBLIC_GAME_SERVER_URL` → **Redeploy**.

`CLIENT_ORIGIN` rules: `https://` plus the host, no path; trailing slashes and spaces are ignored; several origins are separated by commas. Keeping `http://localhost:3000` lets your local web app use the live game server. Vercel preview URLs change on every deploy and aren't in the list, so test on the production domain.

## Step 5. Google OAuth: production origin and redirect URI

- [ ] Google Cloud Console → **APIs & Services → Credentials** → your OAuth client (Web application). Keep the localhost entries and add:
  - **Authorised JavaScript origins:** `https://playroom-xyz.vercel.app`
  - **Authorised redirect URIs:** `https://playroom-xyz.vercel.app/api/auth/callback/google`
- [ ] **Save**. It can take a few minutes to apply.
- [ ] **OAuth consent screen → Test users**: add every friend's Google account (while the app is in Testing, nobody else can sign in).

## Step 6. UptimeRobot: keep the game server awake

Render's free plan sleeps after 15 minutes without requests and takes about a minute to wake. A ping every 5 minutes keeps it awake. It only hits `/health`, which never touches Neon, so Neon still scales to zero.

- [ ] Sign up at <https://uptimerobot.com> (Free plan).
- [ ] **New monitor**:

  | Field | Value |
  | --- | --- |
  | Monitor type | HTTP(s) |
  | Friendly name | PlayRoom game server |
  | URL | `https://playroom-game-server.onrender.com/health` |
  | Monitoring interval | 5 minutes |

- [ ] Optional: add your email as an alert contact, so you hear if the server goes down.
- [ ] After a few minutes the monitor shows **Up**.

Render's free plan gives 750 instance hours a month; one always-awake service uses at most 744, so it fits. Don't run a second free service on the same Render account.

## Step 7. Post-deploy smoke test

Use two Google accounts (two browsers, or a normal and a private window), ideally one on a phone.

- [ ] `https://playroom-game-server.onrender.com/health` shows `{"ok":true,…}`, and UptimeRobot shows **Up**.
- [ ] Landing page loads. DevTools → Network shows a `health` request to the Render URL (status 0 / opaque is expected: it's `no-cors`). No request goes to `localhost`.
- [ ] Sharing the site link in a chat app shows the PlayRoom preview image.
- [ ] **Get started** → Google sign-in → back on `/games`. The catalogue shows Co-op Jigsaw and two "Coming soon" cards.
- [ ] `https://playroom-xyz.vercel.app/dev/jigsaw` answers **404**.
- [ ] `/profile` shows your name, total points and games played.
- [ ] Co-op Jigsaw → **Create room** → lobby opens with a code, no "Can't open this room" error, and no long "Waking the game server" banner.
- [ ] Second account: **Copy invite link** → open it → joins the same room. Both player lists update live.
- [ ] Both: **Join call** with camera and mic → each sees and hears the other.
- [ ] A chat message and a reaction show up on both screens.
- [ ] Player 2 **I'm ready** → host **Start game** → the board fills the screen.
- [ ] Finish the puzzle: both see **Results** in the right order; the call stays connected.
- [ ] Host **Play again** → both back in the lobby. Play a second round.
- [ ] `/profile` total points went up by each round's score.
- [ ] Host picks **Upload from gallery** with a phone photo → both see it → play it to the end. Render **Logs** show `[temp-images] deleted playroom/temp/… (game over, room CODE)`, and the photo is gone from Cloudinary → **Media Library**.
- [ ] **Leave** from the results screen returns to `/games`.
- [ ] Render **Logs**: `[rooms] CODE: game over …`, no DB errors. Vercel → **Logs**: no 500s.
- [ ] About 10 minutes after the last game, Neon → **Monitoring** shows the compute **Idle** (scaled to zero) even though UptimeRobot keeps pinging.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Vercel build: `Set NEXT_PUBLIC_GAME_SERVER_URL and NEXT_PUBLIC_LIVEKIT_URL…` | One of those variables is missing in Vercel. Add it and redeploy |
| Render deploy fails: `env CLIENT_ORIGIN: required on Render` | `CLIENT_ORIGIN` is empty on Render |
| Render deploy fails: `CLIENT_ORIGIN entry "…" must be just https://host` | `CLIENT_ORIGIN` has a path (e.g. `/games`) or a typo |
| Lobby says "The game server refused the connection" | `GAME_SERVER_SECRET` differs between Vercel and Render |
| Lobby stuck on "Waking the game server…", console shows a CORS error | `CLIENT_ORIGIN` on Render doesn't match the Vercel domain exactly |
| Google shows `redirect_uri_mismatch` | Step 5 redirect URI missing or mistyped |
| Google says "access blocked" for a friend | Add them as a test user (step 5) |
| "Upload from gallery" says uploads aren't set up | `CLOUDINARY_*` missing on Vercel (signing) or Render (checking and deleting) |
| Video shows "unavailable right now" | LiveKit variables missing on Vercel, or the free 5,000 participant-minutes are used up |
| Render build: `Cannot find module '…/generated/prisma/…'` | `prisma generate` didn't run. Look for the `postinstall` / `db:generate` step in the build log |
| Neon never goes idle | Something else holds a connection (an open Prisma Studio or SQL client). `/health` doesn't touch the database |

## Where the code still mentions localhost

All of these are local-dev fallbacks; none is used in production once the steps above are done:

| File | What | In production |
| --- | --- | --- |
| `apps/web/lib/socket.ts`, `apps/web/components/warm-game-server.tsx` | `NEXT_PUBLIC_GAME_SERVER_URL` falls back to `http://localhost:4000` | The Vercel build fails if the variable is missing, so the fallback can't ship |
| `apps/web/app/layout.tsx` | Share-image base URL falls back to `http://localhost:3000` | Vercel sets `VERCEL_PROJECT_PRODUCTION_URL`, which is used instead |
| `apps/game-server/src/env.ts` | `CLIENT_ORIGIN` defaults to `http://localhost:3000`; `PORT` defaults to 4000 | On Render `CLIENT_ORIGIN` is required (the server won't start without it) and Render sets `PORT` |
| `apps/web/package.json` | `next dev` / `next start` on port 3000 | Vercel doesn't run these |
| `apps/web/.env.example`, `apps/game-server/.env.example` | localhost placeholders | Templates only |
| `CLIENT_ORIGIN` on Render, Google OAuth client | `http://localhost:3000` kept on purpose | Lets local dev keep working against the same services |

## Later: Milestone 12

When the Oracle VM exists, Milestone 12 moves the game server and video there, and only four Vercel variables change. Render, `render.yaml` and the LiveKit Cloud project stay configured as the fallback.
