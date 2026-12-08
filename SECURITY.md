# Security policy

PlayRoom is a small project for friends, but it handles Google sign-ins, live video and uploaded photos, so security reports are taken seriously.

## Supported versions

Only the current `main` branch and the live deployment built from it are supported.

## Reporting a vulnerability

**Please don't open a public issue, discussion or pull request for a security problem.**

Report it privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability** (a private security advisory that only the maintainer can see). If that option isn't available, contact the maintainer (@sohamkoli29) privately on GitHub and ask for a private channel before sharing details.

Include:

- what the problem is and what an attacker could do with it
- the steps or a proof of concept to reproduce it (against your own local setup, not other players)
- the affected files, routes or socket events, if you know them

You can expect an acknowledgement within 7 days and an update on the fix within 30 days. Credit is given in the fix's release notes unless you'd rather stay anonymous.

## Keys and secrets

- **Never post keys, tokens, passwords, connection strings, session cookies or `.env` contents** in issues, PRs, commits, screenshots, logs or chat. That includes "test" keys shared by the maintainer for development.
- If you think a secret was exposed (committed, pasted or shown in a screenshot), report it privately right away, even if you already deleted it. Git history and caches keep copies, so the key must be rotated.
- Secrets belong only in `apps/web/.env.local` and `apps/game-server/.env`, which are git-ignored. Only the `.env.example` files with placeholders are committed.

## Testing rules

- Test against your own local setup (`pnpm dev`), never against the live site or other people's rooms, accounts or calls.
- No denial-of-service, spam, social engineering or attempts to use up the free-tier quotas of the services PlayRoom runs on (Vercel, Render, Neon, LiveKit, Cloudinary).

## Things that count as security issues here

- Getting points, placements or results the server didn't award (the server is meant to be authoritative)
- Joining a room, call or chat you weren't invited to, or acting as another player
- Socket or API payloads that crash the game server or bypass Zod validation
- Uploaded photos that outlive their game, or that can be read after deletion
- Leaked secrets in the repo, build output or client bundles
