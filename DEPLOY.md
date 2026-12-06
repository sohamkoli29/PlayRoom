# Deploying PlayRoom

PlayRoom runs on three free services:

| Part | Host | What it is |
| --- | --- | --- |
| `apps/web` | Vercel (Hobby) | Next.js pages, sign-in, room APIs, socket and LiveKit tokens |
| `apps/game-server` | Render (free web service) | Socket.IO game server, defined in `render.yaml` |
| Database | Neon (Free) | The same Postgres you use locally, unless you make a separate one |

Video uses LiveKit Cloud, sign-in uses Google OAuth. Both are configured with values only, nothing to host.

Do the steps in this order: **Neon → Render → Vercel → back to Render (CLIENT_ORIGIN) → Google → smoke test.** Render's URL has to exist before Vercel builds, because the web app bakes `NEXT_PUBLIC_GAME_SERVER_URL` into its JavaScript at build time.

Throughout, replace:

- `playroom-xyz.vercel.app` with your Vercel production domain
- `playroom-game-server.onrender.com` with your Render service URL

Never paste these values into chat or commit them. They only go into the Vercel and Render dashboards and your local, git-ignored `.env` files.

---

## 0. Before you start

1. Push the repo to GitHub (both hosts deploy from it).
2. Locally, check the production build works:

   ```powershell
   pnpm install
   pnpm build
   ```

3. Generate two production secrets. Run each line in PowerShell and keep the output somewhere safe (a password manager), not in the repo:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

   That's `AUTH_SECRET` (Vercel only).

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   That's `GAME_SERVER_SECRET`. The **same** value goes into Vercel and Render.

   You can reuse your local values instead, but separate production secrets are safer.

## 1. Neon: push the schema

The schema is applied with `prisma db push` (there are no migration files). Using the same Neon project and branch as local dev is fine for a friends-only app; then the schema and seed are already in place, and this step only makes sure they're current.

From the repo root, with `DIRECT_URL` and `DATABASE_URL` in `apps/web/.env.local` pointing at the database production will use:

```powershell
pnpm db:push
```

```powershell
pnpm db:seed
```

`db:seed` is safe to re-run. It creates or updates the game catalogue. Since Milestone 11 it also disables **Click Race (test)**, which the catalogue no longer shows.

From the Neon console (**Dashboard → Connect**) you need two strings for the hosts below:

- **Pooled** connection string (host contains `-pooler`): `DATABASE_URL` on both Vercel and Render.
- The **direct** one (`DIRECT_URL`) is only for the Prisma CLI on your machine. Neither host needs it.

> Want production data separate from local testing? Create a Neon **branch** (e.g. `production`), use its strings for the hosts, and run the two commands above once with your local `.env.local` temporarily pointing at that branch.

## 2. Render: game server

### Option A: Blueprint (uses `render.yaml`)

1. Render dashboard → **New → Blueprint** → connect the GitHub repo.
2. Render reads `render.yaml` and shows one service, `playroom-game-server` (free plan). Click **Apply**.
3. It asks for the values marked `sync: false`:

   | Key | Value | Where it comes from |
   | --- | --- | --- |
   | `GAME_SERVER_SECRET` | the hex secret from step 0 | you generated it; same value as on Vercel |
   | `DATABASE_URL` | Neon **pooled** string | Neon → Connect (step 1) |
   | `CLIENT_ORIGIN` | `https://playroom-xyz.vercel.app` | your Vercel domain. If you don't know it yet, use `https://<the project name you'll give Vercel>.vercel.app` and fix it in step 4 |
   | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | your Cloudinary values | cloudinary.com → Settings → API Keys, same as on Vercel. The game server verifies uploaded photos and deletes them after the game. Leave empty to turn uploads off |

   `NODE_VERSION=22` and `SKIP_INSTALL_DEPS=true` are already set by the Blueprint.

### Option B: by hand (same result)

**New → Web Service** → the repo, then:

| Setting | Value |
| --- | --- |
| Language / Runtime | Node |
| Branch | `main` |
| Root Directory | *(leave empty: the repo root)* |
| Build Command | `corepack enable && pnpm install --frozen-lockfile && pnpm turbo run build --filter=@playroom/game-server` |
| Start Command | `cd apps/game-server && node dist/index.js` |
| Instance type | Free |
| Health Check Path (Advanced) | `/health` |
| Environment | `NODE_VERSION=22`, `SKIP_INSTALL_DEPS=true`, plus the keys in the table above |

Do not set `PORT`: Render sets it and the server reads it.

### What the build does

1. `corepack enable` switches to the pnpm version pinned in `package.json` (`pnpm@10.14.0`).
2. `pnpm install` installs the workspace. `packages/db`'s `postinstall` runs `prisma generate`.
3. `turbo run build` runs `prisma generate` again (the `db:generate` task) and then `tsup`, which bundles the server plus `@playroom/shared` and `@playroom/db` into `apps/game-server/dist/index.js`.
4. Start runs `node dist/index.js`.

When the deploy is live, open `https://playroom-game-server.onrender.com/health`. It should show `{"ok":true,"uptime":…}`. Copy the service URL for step 3.

If the build fails at `corepack enable`, change the Build Command to:

```text
npm install -g pnpm@10.14.0 && pnpm install --frozen-lockfile && pnpm turbo run build --filter=@playroom/game-server
```

**Free plan behaviour:** the service sleeps after 15 minutes with no requests and takes about a minute to wake. The landing page and `/games` ping `/health` in the background to start the wake-up early, and the lobby shows "Waking the game server…" while it connects. A server restart ends any game in progress (live state is memory only, by design).

## 3. Vercel: web app

1. Vercel dashboard → **Add New… → Project** → import the GitHub repo.
2. **Configure Project**:

   | Setting | Value |
   | --- | --- |
   | Framework Preset | Next.js (auto-detected) |
   | Root Directory | `apps/web` (click **Edit** and pick it) |
   | Build Command | leave the default (`next build`) |
   | Install Command | leave the default. Vercel sees `pnpm-lock.yaml` at the repo root and runs `pnpm install` for the whole workspace |
   | Output Directory | leave the default |

   Keep **Include files outside the root directory in the Build Step** on (it's on by default). The app needs `packages/db` and `packages/shared`. `prisma generate` runs in `packages/db`'s `postinstall`, and the build never connects to the database.

3. **Environment Variables** (add each for **Production**; also tick **Preview** if you want preview builds to work):

   | Key | Value | Where it comes from |
   | --- | --- | --- |
   | `AUTH_SECRET` | base64 secret from step 0 | you generated it |
   | `AUTH_GOOGLE_ID` | OAuth client ID | Google Cloud Console → APIs & Services → Credentials (same client as local) |
   | `AUTH_GOOGLE_SECRET` | OAuth client secret | same place |
   | `DATABASE_URL` | Neon **pooled** string | Neon → Connect |
   | `GAME_SERVER_SECRET` | hex secret from step 0 | must match Render exactly |
   | `NEXT_PUBLIC_GAME_SERVER_URL` | `https://playroom-game-server.onrender.com` | Render service URL, no trailing slash |
   | `LIVEKIT_API_KEY` | API key | cloud.livekit.io → your project → Settings → API keys |
   | `LIVEKIT_API_SECRET` | API secret | same place |
   | `NEXT_PUBLIC_LIVEKIT_URL` | `wss://…livekit.cloud` | LiveKit project dashboard (WebSocket URL) |
   | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | your Cloudinary values | cloudinary.com → Settings → API Keys. Signs gallery uploads. Same values as on Render. Leave out to turn uploads off |

   You don't need `AUTH_URL` or `AUTH_TRUST_HOST` on Vercel, because Auth.js detects the host there. You don't need `DIRECT_URL` either.

4. Click **Deploy**. Node.js 22 is picked up from `engines` in `apps/web/package.json` (check it under **Settings → Build and Deployment → Node.js Version**).
5. Note the production domain (**Settings → Domains**, e.g. `playroom-xyz.vercel.app`).

`NEXT_PUBLIC_*` values are baked in at build time. If you change `NEXT_PUBLIC_GAME_SERVER_URL` or `NEXT_PUBLIC_LIVEKIT_URL` later, **redeploy** (Deployments → ⋯ → Redeploy).

## 4. Wire the two together (CLIENT_ORIGIN ↔ NEXT_PUBLIC_GAME_SERVER_URL)

The browser talks to Render directly, so each side must name the other:

| Setting | Lives on | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_GAME_SERVER_URL` | Vercel | `https://playroom-game-server.onrender.com` |
| `CLIENT_ORIGIN` | Render | `https://playroom-xyz.vercel.app` |

`CLIENT_ORIGIN` is the CORS allow-list. It must be the exact origin: `https://`, no path, no trailing slash. For several, separate them with commas, e.g. a custom domain plus the vercel.app one:

```text
https://playroom-xyz.vercel.app,https://play.example.com
```

If the domain differs from what you entered in step 2, update it on Render (**Environment → Edit → Save, rebuild and deploy**, or **Save and deploy**).

Vercel **preview** URLs change on every deploy and aren't on this list (or on Google's redirect list), so test on the production domain.

## 5. Google OAuth: add the production URLs

Google Cloud Console → **APIs & Services → Credentials** → your OAuth client (Web application) → add, keeping the localhost entries:

- **Authorised JavaScript origins:** `https://playroom-xyz.vercel.app`
- **Authorised redirect URIs:** `https://playroom-xyz.vercel.app/api/auth/callback/google`

Save. It can take a few minutes to apply. While the consent screen is in **Testing**, only the accounts under **OAuth consent screen → Test users** can sign in, so add every friend's Google account there.

## 6. Smoke test checklist

Use two different Google accounts (two browsers, or one normal and one private window):

- [ ] `https://playroom-game-server.onrender.com/health` shows `{"ok":true,…}`.
- [ ] Landing page loads. In DevTools → Network there's a `health` request to the Render URL (status shows as opaque/0 because it's `no-cors`, which is expected).
- [ ] **Get started** → Google sign-in → back on `/games`. The catalogue shows Co-op Jigsaw and two "Coming soon" cards (Click Race is hidden since Milestone 11).
- [ ] `https://<your-app>.vercel.app/dev/jigsaw` answers **404**, and sharing the site link in a chat app shows the PlayRoom preview image.
- [ ] `/profile` shows your name, total points and games played.
- [ ] Co-op Jigsaw → **Create room** → lobby opens with a code. No "Can't open this room" error, and the "Waking the game server" banner clears within about a minute.
- [ ] Second account: **Copy invite link** → open it → it joins the same room. Both player lists update live.
- [ ] Both: **Join call** with camera and mic on → each sees the other's video and hears audio.
- [ ] Chat message and a reaction show up on both screens.
- [ ] Player 2 **I'm ready** → host **Start game** → the board fills the screen with the dock bubble collapsed; a chat message from the other player shows an unread badge and a preview.
- [ ] Finish the puzzle: both see **Results** with the right order. The call is still connected (video never dropped).
- [ ] Host **Play again** → both are back in the lobby. Start a second round to be sure.
- [ ] `/profile` total points went up by each round's score.
- [ ] **Leave** from the results screen returns to `/games`.
- [ ] Render **Logs** show `[rooms] CODE: game over …` and no DB errors. Vercel **Logs** show no 500s.
- [ ] Jigsaw: host picks **Upload from gallery** with a phone photo → both players see it, then start and finish the puzzle. Render **Logs** show `[temp-images] deleted playroom/temp/… (game over, room CODE)`, and the photo is gone from Cloudinary → Media Library.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Lobby says "The game server refused the connection" | `GAME_SERVER_SECRET` differs between Vercel and Render |
| Lobby stuck on "Waking the game server…" for over 2 min, console shows a CORS error | `CLIENT_ORIGIN` on Render doesn't exactly match the Vercel origin |
| Lobby connects to `localhost:4000` | `NEXT_PUBLIC_GAME_SERVER_URL` was missing at build time: set it and redeploy |
| Google shows `redirect_uri_mismatch` | Step 5 redirect URI missing or mistyped |
| "Upload from gallery" says uploads aren't set up | `CLOUDINARY_*` missing on Vercel (signing) or on Render (verifying) |
| Google says "access blocked / app not verified" for a friend | Add them as a test user on the consent screen |
| Video shows "unavailable right now" | LiveKit variables missing on Vercel, or the free monthly allowance is used up |
| Render build: `Cannot find module '…/generated/prisma/…'` | `prisma generate` didn't run. Check the build log for the `postinstall` / `db:generate` step |
