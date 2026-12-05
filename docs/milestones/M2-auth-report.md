# Milestone 2: Google sign-in — report

## 1. What was built

- **Auth.js v5** (`next-auth@5.0.0-beta.32`) with the Google provider, the Prisma adapter (shared client from `packages/db`), and **JWT sessions**. The config is split: `auth.config.ts` has no database access and is used by `proxy.ts`. `lib/auth.ts` adds the adapter, so `User` and `Account` rows are saved in Neon on first sign-in.
- The session exposes `user.id`, `name` (`displayName ?? Google name`), `email` and `image`, typed through module augmentation.
- **`/login`**: PlayRoom branding, a shadcn "Continue with Google" button, and friendly error messages. Signed-in visitors are redirected to `/games`, or to a safe `callbackUrl` if one is given.
- **Route protection (`proxy.ts`)**: everything except `/`, `/login`, `/api/auth/*`, `/posters/*` and static files needs a session. Signed-out visitors go to `/login?callbackUrl=<original path + query>`. Other `/api/*` routes answer `401` JSON instead of redirecting. Pages also re-check the session with `requireUser()`.
- **Header on signed-in pages**: the logo, a Games link, and an avatar dropdown with Profile and Sign out. It is hidden when you're signed out.
- **`/profile`**: Google avatar, email, editable display name, total points, and games played (a count of `RoomPlayer` rows, so 0 for now). It saves through a server action validated by a shared Zod schema (trimmed, 2–24 characters). After a save, the session cookie is re-issued, so the header name updates right away.
- **Landing page**: "Get started" goes to `/login`, or to `/games` if you're signed in.
- **README and `.env.example`** now include the Google OAuth setup steps.

## 2. Files created or changed

Created
- `apps/web/auth.config.ts` — config with no database access (provider, JWT strategy, session callback)
- `apps/web/lib/auth.ts` — full config with the adapter; exports `auth`, `signIn`, `signOut`, `updateSession`, `getSession`, `requireUser`
- `apps/web/lib/auth-actions.ts` — sign-in and sign-out server actions
- `apps/web/lib/redirects.ts` — safe callback URL helpers
- `apps/web/proxy.ts` — route protection
- `apps/web/types/next-auth.d.ts` — Session and User augmentation
- `apps/web/app/api/auth/[...nextauth]/route.ts`
- `apps/web/app/login/page.tsx`
- `apps/web/app/profile/page.tsx`, `profile-form.tsx`, `actions.ts`
- `apps/web/components/site-header.tsx`, `user-menu.tsx`, `user-avatar.tsx`, `google-icon.tsx`
- `apps/web/components/ui/avatar.tsx`, `dropdown-menu.tsx`, `label.tsx` (shadcn)
- `packages/shared/src/schemas/profile.ts`
- `docs/milestones/M2-auth-report.md`

Changed
- `packages/db/prisma/schema.prisma` — `User.displayName String?` (already pushed to Neon)
- `packages/shared/src/index.ts` — exports the profile schema
- `apps/web/app/layout.tsx` — header
- `apps/web/app/page.tsx` — "Get started"
- `apps/web/app/games/page.tsx` — `requireUser`; removed its own Home button (the header has the logo)
- `apps/web/package.json`, `pnpm-lock.yaml` — `next-auth`, `@auth/prisma-adapter`, `zod`
- `apps/web/.env.example`, `README.md` — Google OAuth setup

## 3. Manual steps for you

1. **Your Google values aren't in `apps/web/.env.local` yet.** In that file, `AUTH_SECRET`, `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` still hold the placeholder values from `.env.example`. Maybe the editor didn't save, or the values went into a different file. Put the real values in `apps/web/.env.local`. For `AUTH_SECRET`, run `npx auth secret` in `apps/web`, then delete the old placeholder line.
2. **Restart your dev server.** The `next dev` already running on port 3000 holds the old Prisma client in memory, which doesn't know about `displayName`.

## 4. How to test

1. `pnpm dev`, then open http://localhost:3000. You'll see no header and a "Get started" button.
2. Open http://localhost:3000/games and http://localhost:3000/profile. Both send you to `/login?callbackUrl=…`.
3. Click "Get started", then "Continue with Google", and pick a test-user account. You land on `/games`, and the header shows your avatar.
4. Run `pnpm db:studio`. You'll see your row in `User` and a `google` row in `Account`. `Session` stays empty, because sessions are JWT cookies.
5. Avatar → Profile. Try "A" (you get an error toast), then "  Puzzle Pro  " and Save. The header shows "Puzzle Pro". Reload, and the name is still there. Clear the field and Save to go back to your Google name.
6. Visit `/login` while signed in. You're redirected to `/games`.
7. Avatar → Sign out. You land on `/`, and `/games` redirects to `/login` again.

**What I verified here:** `pnpm install`, `typecheck`, `lint` and `build` all pass. On a production build I checked:
- every redirect and the `401` on `/api/*`
- that `/`, `/login`, `/posters/*` and static files are public
- that a forged cookie is rejected
- that signed-in visitors to `/login` go to `/games`

With a temporary test user (created in Neon, then deleted) and a signed JWT, I also checked `/games` and `/profile`, the 2–24 validation, trimming, that the display name persists after reload and updates in the header, the dropdown, and sign-out.

**Not tested:** the real Google round trip, because the OAuth values in `.env.local` are still placeholders. Steps 3 and 4 are yours to run.

## 5. Suggested commit message

```
feat(auth): add Google sign-in with Auth.js, protected routes and profile page
```

## 6. Differences from the doc (and from your brief)

1. **`User.displayName` added to the schema.** The doc's profile page has a display-name override, but its schema has no column for it. It's nullable, and the app shows `displayName ?? name` everywhere.
2. **JWT sessions instead of database sessions.** The doc says "sessions stored in Neon". As you asked, sessions are signed JWT cookies, and only `User` and `Account` are stored. This also means no session writes during play, which fits the no-extra-DB-writes rule. The `Session` table stays in the schema for the adapter, but it is unused.
3. **`proxy.ts`, not `middleware.ts`, and it runs on Node.js, not the edge.** Next.js 16 renamed middleware to proxy, and proxy always runs on the Node.js runtime. I still kept the split config you asked for: `proxy.ts` imports only `auth.config.ts`, so it verifies the JWT without loading Prisma or querying Neon.
4. **An empty display name is allowed.** Saving it empty clears the override and goes back to the Google name. Any other value must be 2–24 characters after trimming.
5. **`/api/*` (other than auth) returns `401`** instead of redirecting to `/login`, so future fetches get a clear error rather than an HTML page.
6. **Extra login-time write:** Auth.js only copies your Google name and avatar on first sign-in. On later sign-ins I update them when they've changed. The profile save is also a write, but it's a user action, not game state.
7. **Package versions:** Auth.js v5 is still published under the `beta` tag (`5.0.0-beta.32`, which supports Next 16). `@auth/prisma-adapter@2.11.3` lists Prisma ≤6 as its peer, but it works with our Prisma 7 client.
