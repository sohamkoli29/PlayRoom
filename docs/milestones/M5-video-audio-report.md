# Milestone 5 report: video and audio with LiveKit

## 1. What was built

- `POST /api/livekit-token`: needs a session and a seat in a room that isn't finished (same check as `/api/socket-token`). Signs a 2-hour LiveKit token for `playroom-<code>`: identity = user id, name = display name (or Google name), metadata = `{ image }`, grants roomJoin + canPublish + canSubscribe. The signer lives in a `server-only` module. I checked that the secret is not in any client bundle.
- `CallProvider` is mounted once at `/room/[code]`, so the call stays connected from lobby to game. Room options: adaptiveStream, dynacast, camera at 360p / 15 fps with simulcast (a 180p layer), audio with echo cancellation, noise suppression and auto gain. Audio plays from the provider, so collapsing the strip never mutes anyone.
- Pre-join panel in the lobby: camera preview, mic level meter, camera/mic/speaker pickers (no speaker picker on browsers that can't switch it, such as Safari), mic and camera toggles and **Join call**. Choices are saved in `localStorage` (wrapped in try/catch). Phones start with the camera off.
- `VideoStrip`: one tile per participant with a name label, muted-mic icon, green speaking ring and the Google avatar when the camera is off. Your own video is mirrored. In the lobby it's a responsive grid. While PLAYING it's a collapsible strip beside the board on desktop (≥1024 px) and above it on mobile. Collapsed tiles are unmounted, so adaptiveStream stops their video.
- `CallControls`: mic, camera, device menu (mic/camera/speaker), **Leave call** (you stay in the room and get a **Rejoin call** button). **M** and **V** shortcuts work anywhere in the room except while typing.
- Lifecycle: leaving the room (here or in another tab), or leaving the page, disconnects from LiveKit. A tab hidden for over 5 minutes disconnects and rejoins when it's visible again. LiveKit's own reconnects show **Reconnecting video…**. If the same user joins from a second tab, the first tab shows "You joined the call from another tab".
- Failure handling: if the camera or mic is blocked, you join without it and see a dismissible banner explaining how to allow it. If the token or connection fails, or the free-plan limit is reached, you see "Video is unavailable right now — the game still works" with a **Retry** button. There's also a "Click to hear the others" button for when the browser blocks autoplay.

## 2. Files

New:
- `apps/web/app/api/livekit-token/route.ts`
- `apps/web/lib/livekit.ts`: token signer (server-only)
- `apps/web/lib/call-prefs.ts`: localStorage prefs, mobile detection, speaker support check
- `apps/web/store/call-store.ts`: call phase, prefs, blocked devices (Zustand)
- `apps/web/components/call/call-provider.tsx`: Room, join/leave, hidden-tab handling, shortcuts, audio
- `apps/web/components/call/call-panel.tsx`: `LobbyCall` (grid) and `GameCallStrip` (collapsible strip)
- `apps/web/components/call/pre-join.tsx`
- `apps/web/components/call/video-strip.tsx`
- `apps/web/components/call/call-controls.tsx`
- `apps/web/components/call/call-banners.tsx`
- `apps/web/components/call/device-select.tsx`
- `apps/web/components/call/use-devices.ts`
- `packages/shared/src/schemas/call.ts`: token request schema, room name, metadata parser

Changed:
- `apps/web/app/room/[code]/page.tsx`: wraps the room in `CallProvider`
- `apps/web/components/room/lobby.tsx`: video card in the lobby, strip next to the game area, Leave also ends the call
- `apps/web/package.json`, `pnpm-lock.yaml`: livekit-server-sdk 2.20.1, livekit-client 2.26.2, @livekit/components-react 2.9.26, @livekit/components-styles 1.2.0, server-only
- `packages/shared/src/index.ts`
- `apps/web/.env.example`, `README.md`: new "LiveKit setup" section

## 3. Manual steps for you

None beyond what you've already done: the three LiveKit variables are in `apps/web/.env.local`. Run `pnpm install` once to get the new packages.

## 4. How to test

1. Run `pnpm install`, then `pnpm dev`.
2. Browser A (for example Chrome) signs in as test user 1 and creates a jigsaw room. Browser B (another browser or profile) signs in as test user 2 and opens the invite link.
3. In both: check the camera preview and the mic meter, then press **Join call**. Allow the camera and mic. Both tiles should show video and you should hear each other (use headphones to avoid echo).
4. Press **M** or **V** in one browser (or click the buttons). The other browser should show the muted-mic icon or the avatar straight away. Typing M or V in the chat box should only type the letter.
5. Use the gear menu to switch camera or mic. The other side should see or hear the new device.
6. User 2 presses **I'm ready**, then the host presses **Start game**. The tiles should move into the side strip with no "Reconnecting video…" in between. Collapse and expand the strip.
7. Press **Leave call**, then **Rejoin call**.
8. In one browser, block the camera from the address bar and reload. Join call: you should join with audio only, see the amber banner and still be able to play.
9. One player presses **Leave**. Their tile should disappear for the other player.

## 5. Suggested commit message

`feat(call): add LiveKit video and audio with pre-join, video strip, call controls and token route`

## 6. Differences from the doc, and why

- **RoomContext instead of `<LiveKitRoom>`.** The doc says to render `<LiveKitRoom token serverUrl connect>`. I create the `Room` myself and pass it to `RoomContext.Provider`, which comes from the same library. This gives full control over when to connect (after the pre-join panel), the 5-minute hidden-tab disconnect, Retry and "Leave call but stay in the room". It is still mounted once at the room level, as the brief asks.
- **Custom tile and button UI.** The doc mentions `TrackToggle`. I built the controls from shadcn buttons and LiveKit hooks to follow the project's "shadcn first" rule. `@livekit/components-styles` is installed as the brief asked, but it isn't imported because no LiveKit prefab components are used.
- **Joining is a click.** The call starts when the player presses **Join call** in the lobby (or in the strip during a game), not on page load. That click also satisfies the browser's autoplay rule for audio.
- **Not in the doc:** a `server-only` dependency, so a client import of the token signer fails the build.

## Test notes and limits

- Tested with a production build and two test users in one room in the in-app browser, which blocks camera and mic. That covered the token route (200, and 401/403/400 for the error cases with the expected token claims), both players joining and seeing each other's tiles, the "device blocked, join anyway" path and banner, the call surviving Start with no new token and no reconnect, collapsing and expanding the strip, Leave call and Rejoin, leaving the room removing the tile for the other player, and the unavailable banner with Retry (simulated token failure).
- **Not tested here, because the test browser has no camera or mic:** real video and audio, the mic meter, live mute and camera-off for real tracks, device switching, and the 5-minute hidden-tab pause (not practical to wait out). Please check those with steps 3–5.
- Testing left room `9DB3WM` with no players. Its status stays PLAYING in Neon because the game server was stopped before its 10-minute close.
