# CI/CD report: GitHub Actions checks for PRs

Date: 2026-12-09. No deploy steps and no secrets: Vercel and Render keep deploying from GitHub themselves.

## 1. What was built

- **`ci.yml`**: on every PR and every push to `main`. Parallel jobs **Typecheck**, **Lint**, **Test**, **Build** (game server, then web), **Game budgets** (moved in from `game-budgets.yml`), **Docker (arm64)** (does nothing until `apps/game-server/Dockerfile` exists), and **CI result**, which writes a pass/fail table to the run summary and is the one check branch protection needs. Node from `.nvmrc`, pnpm through corepack, pnpm store cache, Turborepo local cache (`.turbo/cache`) and Next.js build cache through `actions/cache`. A new push to a PR cancels its older run; runs on `main` are never cancelled.
- **Shared setup action** `.github/actions/setup`: setup-node, `corepack enable`, store cache, `pnpm install --frozen-lockfile`. Every job uses it.
- **`secret-scan.yml`**: Gitleaks on every push and PR, full history, fails on a committed key or token.
- **`pr-title.yml`**: fails unless the PR title is `type(scope): summary` with type feat, fix, docs, game, test, refactor, perf, style, build, ci, chore or revert.
- **`dependabot.yml`**: weekly (Mondays). npm minor and patch grouped in one PR, majors one each, Actions grouped; at most 4 npm + 1 Actions PR open. Prefixes `chore(deps)` / `ci(deps)` so Dependabot titles pass the PR title check. Known pins are ignored (TypeScript minor/major, ESLint/Prisma/@types/node majors).
- **`pnpm ci:check`**: typecheck, lint, test and build through Turborepo, then the game budgets.
- **`render.yaml`**: `autoDeployTrigger: checksPass`, so Render deploys `main` only after its checks pass.
- Docs: CI badges in README, "CI and deployments" in CONTRIBUTING (what runs, previews, merge = production, local command), PR title rules, PR template lines, AGENTS.md and ADDING_A_GAME.md now point at the CI check.

No code change was needed for CI: in a clean copy with **no `.env` files and no env vars**, `pnpm install --frozen-lockfile` (incl. `prisma generate`), typecheck, lint, test and build (16/16 tasks, nothing cached) and `pnpm check:budgets` all passed. So CI sets no placeholder env values at all.

## 2. Files

Created:
- `.github/workflows/ci.yml`
- `.github/workflows/secret-scan.yml`
- `.github/workflows/pr-title.yml`
- `.github/dependabot.yml`
- `.github/actions/setup/action.yml`
- `docs/milestones/ci-cd-report.md`

Changed:
- `package.json` (`ci:check` script)
- `render.yaml` (`autoDeployTrigger: checksPass`)
- `README.md` (badges, `ci:check` in Root scripts, Deploying note)
- `CONTRIBUTING.md` (PR title rule, types incl. `game`, `ci:check`, new "CI and deployments" section)
- `DEPLOY.md` (Auto-Deploy row in the Render table)
- `AGENTS.md`, `docs/ADDING_A_GAME.md` (budgets now a CI job; `ci:check`; PR title rule)
- `.github/PULL_REQUEST_TEMPLATE.md` (PR title and `ci:check` lines)

Deleted:
- `.github/workflows/game-budgets.yml` (now the **Game budgets** job in `ci.yml`, same command, so there's one summary and one required check)

## 3. Manual steps (GitHub, Render, Vercel)

Do these **after** the branch is pushed and one PR has run, because GitHub only lists a status check in the protection picker once it has run in the repo.

### GitHub: Actions permissions
Repo → **Settings → Actions → General**
- **Actions permissions**: *Allow all actions and reusable workflows* (simplest), or *Allow sohamkoli29, and select non-sohamkoli29, actions* with **Allow actions created by GitHub** ticked and this allow list: `gitleaks/gitleaks-action@*, docker/setup-qemu-action@*, docker/setup-buildx-action@*, docker/build-push-action@*`
- **Approval for running fork pull request workflows from contributors**: *Require approval for all external contributors*
- **Workflow permissions**: *Read repository contents and packages permissions*; leave **Allow GitHub Actions to create and approve pull requests** unticked
- Save.

### GitHub: merge settings
Repo → **Settings → General → Pull Requests**
- Tick **Allow squash merging** with default message **Pull request title**; untick **Allow merge commits** and **Allow rebase merging** (the PR title becomes the commit on `main`).
- Tick **Automatically delete head branches**.

### GitHub: branch protection for `main`
Repo → **Settings → Branches → Add classic branch protection rule** (Branch name pattern: `main`)
- ☑ **Require a pull request before merging**; Required approvals: **0** while you're the only maintainer (GitHub doesn't let you approve your own PR), raise to 1 when someone else can review.
- ☑ **Require status checks to pass before merging** → ☑ **Require branches to be up to date before merging** → search and add exactly:
  - `CI result`
  - `Gitleaks`
  - `PR title`
  (`CI result` already fails if Typecheck, Lint, Test, Build, Game budgets or Docker fails, so you don't need to add those one by one. Adding them too is harmless. Don't add `Vercel`: it waits on Vercel, not on code.)
- ☑ **Require conversation resolution before merging** (optional, recommended).
- ☑ **Require linear history**.
- Leave **Allow force pushes** and **Allow deletions** unticked.
- **Do not allow bypassing the above settings**: leave unticked for now, so you can still fix `main` in an emergency.
- Create.

### GitHub: Dependabot
Repo → **Settings → Advanced Security** (older UI: *Code security and analysis*): turn on **Dependabot alerts** and **Dependabot security updates**. Version updates start by themselves from `.github/dependabot.yml` once it's on `main`. If the repo is **public**, also turn on **Secret Protection → Push protection** (free for public repos; it blocks a secret before it's pushed, Gitleaks catches it after).

### Render
Dashboard → **playroom-game-server → Settings → Build & Deploy → Auto-Deploy** → **After CI Checks Pass** → Save. `render.yaml` now says the same (`autoDeployTrigger: checksPass`), so a Blueprint sync keeps it. Render treats skipped checks as passing, so the no-op Docker job doesn't block it.

### Vercel
Project → **Settings → Git**
- Connected repository is `sohamkoli29/PlayRoom`, **Production Branch** = `main`.
- **Pull Request Comments** on (posts the preview URL on each PR).
- Preview deployments: Project → **Settings → Environments → Preview** should be enabled for all non-production branches (it's on by default). No **Ignored Build Step** is set.
- Project → **Settings → Environment Variables**: `NEXT_PUBLIC_GAME_SERVER_URL` and `NEXT_PUBLIC_LIVEKIT_URL` must also be ticked for **Preview**, or every PR preview build fails on purpose (`next.config.ts`). Sign-in and the database on previews also need the other variables ticked for Preview; Google sign-in won't work on preview URLs unless you add them to the OAuth client, so previews are for looking at pages.

## 4. How to test it yourself

1. `pnpm install`, then `pnpm ci:check`: ends with "All games are within budget." and exit code 0.
2. Push the branch and open a PR titled e.g. `ci: add GitHub Actions checks, secret scan and Dependabot`. On the PR's **Checks** tab you should see CI (Typecheck, Lint, Test, Build, Game budgets, Docker (arm64), CI result), Secret scan (Gitleaks) and PR title, all green. Open **CI result** → Summary for the table.
3. Edit the PR title to `update stuff`: **PR title** turns red within seconds. Change it back: green.
4. Optional: push a commit with a type error to a scratch branch PR: only **Typecheck** and **CI result** fail.
5. Optional: on a throwaway branch, commit a fake but realistic-looking token (e.g. a string shaped like a GitHub token `ghp_` + 36 letters) to a file: **Gitleaks** fails. Then close the PR and delete the branch without merging.
6. Then do the branch protection steps above and check the PR shows "Required" next to the three checks.

## 5. Suggested commit message

```text
ci: add GitHub Actions CI, secret scan, PR title check and Dependabot
```

## 6. Differences from the request, and why

- **No actionlint run.** It isn't installed on this PC and I didn't download it. I parsed every workflow with js-yaml, checked job names and `needs`, and tested the PR-title regex against good and bad titles. To lint them yourself: `winget install rhysd.actionlint` (or the Docker image `rhysd/actionlint`), then `actionlint` in the repo root.
- **Gitleaks not run locally** for the same reason. If it flags an old false positive on its first run, add a `.gitleaks.toml` allow-list for that path.
- **`game-budgets.yml` folded into `ci.yml`** (the "integrate, don't duplicate" note): same command, now part of the CI summary and covered by `CI result`.
- **Action versions upgraded**: the old budgets workflow used `checkout@v4` / `setup-node@v4`, which run on Node 20, removed from GitHub runners in September 2026. All workflows now use current majors (checkout v7, setup-node v7, cache v6, gitleaks-action v3, docker actions v4/v4/v7), and Dependabot keeps them current.
- **pnpm via corepack instead of `pnpm/action-setup`**, as asked. setup-node's own pnpm cache is turned off because pnpm isn't installed yet at that point; the store is cached with `actions/cache` instead.
- **No placeholder env values**: the build needed none (checked in a clean copy), so CI sets none.
- **Separate jobs, not steps**: clearer failures, but each job installs dependencies (~1 min with a warm cache). Free and unlimited on a public repo; on a private repo a full run costs about 10–15 of the 2,000 free minutes a month.
- **Dependabot "max 5 open PRs"** is split 4 npm + 1 Actions, because the limit is per ecosystem.
- **Docker job**: there is no `apps/game-server/Dockerfile` yet, so the job only writes "nothing to build" to the summary. It builds linux/arm64 with buildx + QEMU (no push) automatically once Milestone 12 adds the file. Not required in branch protection until then.
- **Added `autoDeployTrigger: checksPass` to `render.yaml`** so the Blueprint and the dashboard setting agree.
- **README badges** show only to people with access while the repo is private.
