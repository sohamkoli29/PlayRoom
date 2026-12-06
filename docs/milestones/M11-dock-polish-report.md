# Milestone 11 report: communication dock and polish

Date: 6 Dec 2026. Final milestone of the roadmap. No Git commands were run; nothing was committed.

## 1. What was built

**Communication dock (replaces the video strip and the chat drawer/card in the room).** A round "+" bubble (bottom-right at first) expands two sub-bubbles with a spring animation: Audio & Cam and Chat. Each opens its own panel next to the bubble. The existing LiveKit call (`CallProvider`) and chat (room store, `ChatPanel` bubbles) are reused unchanged.

- Pin toggle on each panel header. Pinned on desktop: a floating window, dragged by its header, resized from the corner handle (min/max sizes per panel), always kept inside the viewport, and it stays open when the bubble collapses or you click the board. Unpinned: a popover that closes on an outside click, Esc, or opening the other panel. Both can be pinned at once. Nothing blocks the board outside a panel's own area (the dock layer is `pointer-events: none`).
- The bubble drags and snaps to the nearest corner. It automatically slides clear of the scoreboard and the timer (elements marked `data-dock-avoid`), including while you scroll.
- Status on the collapsed bubble: red dot when your mic is muted, a pulsing green ring while anyone speaks, an unread chat count. The sub-bubbles show the same states individually.
- New messages from others, while chat is closed, flash a one-line preview ("Ben Shah: nice!") beside the bubble for 3 s; clicking it opens chat. Opening chat clears the count.
- Remembered per device in localStorage (`playroom:dock`, every access in try/catch): the corner, each panel's pin state, and pinned windows' position and size.
- First-time defaults: lobby both pinned (on wide screens the lobby leaves a column free for them), playing both unpinned with the bubble collapsed, results Audio & Cam pinned. Once you change a panel, your choice wins in every phase.
- Phones (< 768 px): the bubble sits bottom-right above the safe area; panels open as bottom sheets that close on a swipe down; a pinned panel becomes a mini view (a row of small tiles with mic and camera buttons, or the last 2 messages plus the input) with an expand button. The page pads its bottom by the mini views' height so nothing gets stuck under them.
- Audio & Cam panel: tiles with avatar when the camera is off, speaking ring and muted icon; a grid/speaker layout toggle; mic, camera, device picker, leave/rejoin call; the Milestone 5 pre-join check before joining.
- Shortcuts: M mic, V camera (existing), C toggles chat, Esc closes the open popover (or collapses the bubble). Ignored while typing.
- Accessibility: `aria-expanded`/`aria-controls` on the bubbles, a focus trap in an open popover or sheet (focus returns to the sub-bubble when it closes), visible focus rings, screen-reader labels for muted, speaking and unread states, and per-tile labels.

**Polish**

- Sounds: piece snap, piece placed, join, streak, puzzle complete, chat message, player joined/left. Eight WAV files of 1–13 KB in `public/sounds`, fetched only when first played. Mute toggle next to Leave, remembered per device; it also turns off the short vibration phones give on your own correct placement.
- Mobile: 100-piece cap when the host is on a touch device (200 and 300 are disabled with "(desktop only)", the Pieces field says why, and a bigger count picked elsewhere is lowered once); phone guests see a warning if the host picked more. The lobby, results and catalogue are responsive. The dock never takes board touches outside its own buttons and panels.
- Loading and empty states: skeletons for the catalogue, profile and room; "Waking the game server…" and "Reconnecting…" now use one floating overlay style; empty chat and no-games states.
- Errors: separate error boundaries around the game and the dock (one crash doesn't take down the room, "Try again" remounts that part); toasts when the game-server connection drops ("Back online" when it returns) and when video becomes unavailable (upload failures already toasted); custom 404 ("This piece is missing") and 500 pages, plus a last-resort `global-error`.
- Landing page: hero, "How it works" in 3 steps, a jigsaw preview cut by the real `jigsaw-core` generator from the City poster (pure SVG, 35 KB thumbnail, a few loose pieces gently bobbing), and Get started buttons.
- Production hygiene: `/dev/*` returns 404 in production builds (checked: `next start` → 404). Click Race is disabled by the seed and hidden from the catalogue; its code stays. Metadata (title, description, Open Graph, Twitter card, theme colour), a favicon (`app/icon.svg`) and a generated OG image (`/opengraph-image`). Toasts moved to top-centre, away from the bubble.

## 2. Files

New (apps/web unless noted):

- `components/dock/communication-dock.tsx`, `dock-bubble.tsx`, `dock-panels.tsx`, `call-status-bridge.tsx`, `use-chat-notifications.ts`, `use-dock-gutter.ts`, `use-focus-trap.ts`, `use-layout.ts`
- `lib/dock-geometry.ts`, `lib/dock-prefs.ts`, `lib/sounds.ts`, `lib/use-media-query.ts`, `store/dock-store.ts`
- Tests: `lib/dock-geometry.test.ts`, `store/dock-store.test.ts`, `vitest.config.ts`
- `components/error-boundary.tsx`, `components/sound-toggle.tsx`, `components/room/use-room-feedback.ts`, `components/landing/jigsaw-preview.tsx`, `components/ui/skeleton.tsx`
- `app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx`, `app/icon.svg`, `app/opengraph-image.tsx`, `app/dev/layout.tsx`, `app/games/loading.tsx`, `app/profile/loading.tsx`, `app/room/[code]/loading.tsx`
- `public/sounds/*.wav` (8 files), `scripts/generate-sounds.py` (repo root)

Changed:

- `components/room/lobby.tsx` (dock instead of LobbyCall/GameCallStrip/ChatDrawer/chat card, sound toggle, error boundaries, responsive spacing, touch warning)
- `components/call/call-panel.tsx` (now the dock's `CallPanelBody` and phone `CallMini`), `components/call/video-strip.tsx` (grid/speaker/row layouts, container-query columns, tile labels), `components/call/pre-join.tsx` (container-query columns)
- `components/room/chat-panel.tsx` (mini mode, input id, empty state), `components/room/reactions.tsx` (compact size), `components/room/connection-banner.tsx` (overlay style), `components/ui/avatar.tsx` (initials contrast)
- `games/jigsaw/use-jigsaw-sync.ts` (sounds, vibration), `games/jigsaw/settings-panel.tsx` (touch cap), `games/jigsaw/scoreboard.tsx` and `board-hud.tsx` (`data-dock-avoid`), `games/catalog.ts` (`HIDDEN_GAMES`)
- `app/page.tsx` (landing), `app/layout.tsx` (metadata, viewport, toaster position), `app/games/page.tsx` (hide retired games, empty state, spacing), `app/globals.css` (landing animation), `proxy.ts` (production /dev 404, public OG image, skip /sounds)
- `apps/web/package.json` (vitest devDependency, `test` script), `pnpm-lock.yaml`
- `packages/shared/src/schemas/jigsaw.ts` (`TOUCH_MAX_PIECES = 100`), `packages/db/prisma/seed.ts` (Click Race disabled)
- `README.md`, `DEPLOY.md`

No longer used: `apps/web/components/room/chat-drawer.tsx` (see manual steps).

## 3. Manual steps for you

1. In the repo folder (PowerShell): `pnpm install` (adds Vitest to the web app).
2. `pnpm db:seed` so Neon disables Click Race. Re-run it against the production branch too if you use one.
3. Delete `apps/web/components/room/chat-drawer.tsx` if it's still there (nothing imports it any more). I couldn't delete files in your folder from this thread unless you allowed it.
4. No new accounts or environment variables. The share image uses Vercel's built-in `VERCEL_PROJECT_PRODUCTION_URL` automatically.
5. Cloudinary is still blocked on changing the API key's role to admin, as before. Upload-failure toasts work; real uploads weren't tested.

## 4. How to test it yourself

1. `pnpm dev`, then sign in with three accounts: two desktop windows and one Chrome DevTools device-mode window (iPhone 12/13 size).
2. Create a jigsaw room and join from the other two. In the lobby both panels are pinned (on the phone, as two mini views at the bottom). Chat from one player: no unread badge while chat is pinned.
3. Press M (not in a text field): a red dot appears on the bubble. Join the call in the Audio & Cam panel; while someone talks the bubble gets a green ring and their tile a green border.
4. Ready up and start. The bubble is collapsed and the board has the whole width. Drag pieces as usual.
5. From another player, send a chat message: an unread badge and a 3-second preview appear beside the bubble. Click the preview: chat opens and the badge clears. Click the board: the popover closes. Press C to open chat again and Esc to close it.
6. Tap + → Audio & Cam, then Chat: only one popover stays open. Pin both: they stay open while you keep playing. Drag one by its header, resize it from the corner, and drag the bubble to another corner: it snaps, and never sits on the scoreboard or the timer.
7. Reload: pins, window spots and the corner come back.
8. Phone window: tap + → Chat opens a bottom sheet; swipe it down to close. Pin Audio & Cam: it becomes a mini row; the expand button opens it full again.
9. Sounds: snaps, placements, chat and joins play; the speaker button next to Leave mutes them (remembered after a reload).
10. Phone as host: the Pieces menu stops at 100 and says why.
11. `pnpm build` then `pnpm --filter @playroom/web start`: `http://localhost:3000/dev/jigsaw` shows the 404 page.
12. `pnpm test`, `pnpm typecheck`, `pnpm lint`.

## Checks I ran (cloud copy of the repo, local Postgres and game server, `next start`)

- `pnpm typecheck`, `pnpm lint`, `pnpm build`: pass. `pnpm test`: 258 tests pass (web 20 new, game-server 57, jigsaw-core 181).
- Scripted 3-player game in headless Chrome (two desktop 1440×900, one iPhone 13 emulation): 32 of 32 dock checks pass. They cover lobby defaults, live unread badge, preview and its 3-second timeout, the preview opening chat, focus moving into the popover, closing on a board click and on Esc, one popover at a time, dragging a board piece with the dock collapsed, pinning both, window drag, resize and viewport clamping, corner snap, everything surviving a reload, the bubble avoiding the scoreboard and timer, the phone bottom sheet with swipe-down, phone mini view and expand, the muted dot from M, lazy sound loading, and mute persistence.
- Touch cap: a phone host's 300-piece room was lowered to 100; 200 and 300 show as disabled.
- `/dev/jigsaw` → 404 in the production build. Unknown page (signed in) → the custom 404.
- Lighthouse 12 (Chrome 158, local production build):

  | Page | Preset | Performance | Accessibility | Best practices | SEO |
  | --- | --- | --- | --- | --- | --- |
  | `/` (signed out) | mobile | 92 | 100 | 100 | 100 |
  | `/` (signed out) | desktop | 100 | 100 | 100 | 100 |
  | `/games` (signed in) | mobile | 91–96 (3 runs) | 96 | 100 | 100 |
  | `/games` (signed in) | desktop | 100 | 96 | 100 | 100 |

  Fixed along the way: avatar-initials contrast, and the catalogue skeleton now shows the real heading (mobile performance had dropped to 83). Left alone: the account-menu button is labelled "Account menu" while it shows initials (`label-content-name-mismatch`), and the dimmed "Coming soon" cards are low-contrast on purpose. Real numbers on Vercel will differ a little.

Not tested here: the speaking ring and real video tiles. The test machine has no LiveKit project, camera or mic, and I wasn't allowed to run a local LiveKit server, so check step 3 with real people. The ring is driven by LiveKit's `useSpeakingParticipants`, the same signal the tiles already used.

## 5. Suggested commit message

```
feat(room): add floating communication dock and launch polish

- pinnable Audio & Cam and Chat panels behind one draggable bubble
- unread badge, chat preview, muted dot and speaking ring
- phone bottom sheets and mini views, shortcuts, focus trap
- sounds with a mute toggle, 100-piece cap on touch devices
- skeletons, error boundaries, 404/500 pages, new landing page
- /dev 404 in production, Click Race hidden, metadata and OG image
```

## 6. Differences from the doc, and why

- **Esc in a dock text field.** The brief says shortcuts are ignored while typing. M, V and C are. Esc still closes the open panel when the focus is in that panel's own message field, because a focus-trapped popover must always be escapable. Esc in any other field does nothing.
- **Touch cap scope.** The cap applies on the host's device (the host picks the count for everyone). The game server doesn't know which players are on phones, so a phone guest in a bigger puzzle only sees a warning. Enforcing it for every player would need a new "on a touch device" flag in `room:join`; say if you want that.
- **Hiding Click Race.** `enabled = false` alone shows a game as "Coming soon", so the catalogue also skips slugs in `games/catalog.ts` → `HIDDEN_GAMES`. Its code and the `/api/games` filter are unchanged.
- **Lobby layout.** The lobby's own chat card and video card are gone (the dock replaces them). On screens 1024 px and wider the lobby leaves a right-hand column free while panels are pinned, so the default windows don't cover the settings.
- **Closing a pinned window** with its X unpins it (remembered), since a pinned panel by definition stays open.
- **Sounds** are tiny generated WAVs (by `scripts/generate-sounds.py`), not MP3, so there's nothing to license and every browser plays them. Player joined/left sounds come from the existing `room:state` presence, so no new socket events.
- **Folder structure.** The dock lives in a new `components/dock/` folder (the doc lists `components/call` and `components/room`), since it wraps both.
- **Grid/speaker layout** isn't remembered between visits. The brief only lists the corner, pins and window spots.
