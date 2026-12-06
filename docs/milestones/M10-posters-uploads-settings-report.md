# Milestone 10 report: Posters, temporary gallery uploads, piece shapes and rotation

## 1. What was built

### Part A: posters

- **`pnpm posters:prepare`** (`scripts/prepare-posters.mjs`, sharp):
  - It reads every jpg/png/webp/heic photo in `apps/web/posters-src/` (git-ignored) and applies its EXIF orientation.
  - It centre-crops landscape photos to 4:3 and portrait ones to 3:4, and resizes them to 1600 px on the long side.
  - It writes `apps/web/public/posters/<slug>.jpg` under 500 KB, stepping JPEG quality down until it fits. It also writes a 400 px thumbnail to `public/posters/thumbs/<slug>.jpg`.
  - It regenerates `packages/shared/src/poster-manifest.ts` with slug, title (from the file name), file, thumb, width and height. The first entry is the default poster.
  - If `posters-src/` is missing or empty, it falls back to `apps/web/posters-originals/` with a warning. It never deletes files: posters that are no longer in the manifest are listed for you to remove.
- **Current posters:** City 447 KB, Forest 461 KB and Sunset 75 KB (all 1600 px; City is 4:3, Forest and Sunset are 3:4), each with a thumbnail.
- **Lobby poster picker:**
  - The host sees a thumbnail grid. The chosen one has a ring and a tick, and each tile is a radio with the poster's title as its label.
  - Everyone else sees the same grid read-only, and it updates live as the host picks.
  - Under the grid, a preview of the chosen picture shows the real cut lines for the current settings. Non-hosts see it too.

### Part B: temporary gallery uploads

- **Browser (`apps/web/games/jigsaw/upload-photo.ts`):**
  - The host's "Upload photo" tile accepts jpg, png, webp and heic/heif.
  - HEIC is converted with `heic-to`, which is loaded only when a HEIC file is picked.
  - EXIF orientation is applied (`createImageBitmap` with `imageOrientation: "from-image"`, falling back to `<img>`).
  - The photo is drawn to a canvas at most 2048 px on the long side and re-encoded as JPEG, lowering quality until it is under 2 MB.
  - The tile shows "Preparing…", then "Uploading N%" with a progress bar, then "Checking…".
- **`POST /api/uploads/sign`** (`apps/web/app/api/uploads/sign/route.ts`, `apps/web/lib/cloudinary.ts`):
  - It only works for the signed-in host of a jigsaw room that is in LOBBY. Otherwise it answers 401, 404, 403, 409 or 400. Without Cloudinary keys it answers 503.
  - It signs a single upload with a fixed `public_id` of `playroom/temp/<code>_<random>`, tags `temp,room_<code>` and `allowed_formats` jpg,png,webp. On accounts that use dynamic folders it also sets `asset_folder=playroom/temp`.
  - The browser uploads straight to Cloudinary, and the API secret never leaves the server.
- **Game-server check** (`apps/game-server/src/cleanup/tempImages.ts`):
  - The host sends `room:settings` with `image: { source: "upload", url, publicId, width, height }`.
  - The game server looks the photo up with the Cloudinary Admin API. It must be in `playroom/temp/`, tagged `temp` and `room_<this code>`, be a jpg/png/webp `image/upload` of at most 3 MB, and have a `https://res.cloudinary.com/` URL.
  - The url, width and height it stores come from Cloudinary, not from the browser. A forged id, another room's photo or an outside URL is refused with an error toast.
- **Loading:** every client loads the picture through `c_fill,w_1600,h_1200,q_auto,f_auto` (or 1200×1600 for portrait photos) with `crossOrigin="anonymous"`.
- **Deletion,** always `destroy(publicId, { invalidate: true })`, each one logged as `[temp-images] deleted <id> (<reason>, room <code>)`:
  - **game over**, before the results are saved
  - **image swapped**, when the host picks another poster or photo
  - **room closed**
  - **server restarted**, for a room that is loaded with an upload still in its settings
  - **unused**, when a photo is checked but the settings changed before it could be used
  - **sweep**, which runs at startup and then every hour and deletes anything in `playroom/temp/` older than 6 hours (`TEMP_SWEEP_INTERVAL_MS` and `TEMP_MAX_AGE_MS` shorten this for testing)

  After each delete, `Room.settings` no longer holds the url or publicId.
- **Play again** after an uploaded photo resets the picture to the first poster. The host sees "Pick a new photo or poster" (`RoomState.hostNotice`), and Start is blocked until a playable picture is chosen.
- **Results screen:** the uploaded photo is already deleted, so the thumbnail shows a neutral placeholder.

### Part C: piece shapes, cuts and rotation (`packages/jigsaw-core`)

- **Knob styles:**
  - classic (unchanged)
  - **peanut:** two lobes with a pinched waist
  - **round:** a near-circular head on a narrow neck
  - **square:** straight edges, no knobs
  - **mixed:** a seeded pick per edge among classic, peanut and round
  - **peanut weave** (added after your review, from your photo): no knobs. Pieces are two cells long and sit in 2 × 2 blocks that alternate a pair laid across with a pair laid down (a basket weave). Every cut is one smooth hump per cell, and the humps alternate along each line, so the cut lines read as continuous waves and the pieces come out as peanut and vase shapes. A requested piece count of N gives about N two-cell pieces.
- **Knobs per edge 2:** knobs sit at about 1/3 and 2/3 of each edge, both facing the same way, each at 62% size.
- **Cut styles:**
  - **grid:** straight lines
  - **wavy:** each cut line is a smooth wave
  - **random:** inner corners jitter by up to 20% of a cell (border corners only slide along the border), plus a gentler wave
- **Knobs on curved edges:** knobs are drawn in the edge's own frame and mapped onto the curved or jittered line along its normal (`edges/warp.ts`). Each edge is one shared object used by both neighbours, so they still fit exactly.
- **Knob sizing:** knobs shrink when there's little room beside the edge or the corner is sharp (`knobUnitLimit`, `cornerAngleScale`), so pieces never self-intersect.
- **Rotation** (`rotation.ts`, `board.ts`, `snap.ts`):
  - Pieces start at a seeded 0°, 90°, 180° or 270°.
  - `Board.rotate(id, "group" | "piece")` turns a single piece or a group 90° clockwise around the group's centre.
  - A piece only places when its rotation is 0. A join needs equal rotation and the correct offset in the rotated frame.
  - Snapshots carry `r`.
- **Two-cell pieces** (for the weave): a piece can now span two cells. Each side holds a list of cuts, snapping and group turns use each piece's own centre (`rotatedOffset`), the scatter makes room for the biggest piece, and the rotate handle sits on the turned footprint.
- **Multiplayer:**
  - New events `piece:rotate { pieceId, around }` and `piece:rotated { pieceId, rotation, x, y, by }`.
  - The game server validates rotations: at most 8 per second, a placed piece can't turn, and a piece held by someone else can't turn. A turn while dragging turns just the dragged piece.
  - Rotations are part of `jigsaw:init` and `jigsaw:state`.
- **Turning on the board:** a round rotate handle appears on the selected piece (tap it), or right-click the piece, or press **R** (it turns the dragged piece, or else the selected one).
  - Turns animate.
  - The glow and held outlines follow the turned shape.
  - A hint line under the board explains the controls.
- **Lobby settings:**
  - Every control is enabled, and the "Soon" markers are gone.
  - Knob shape and cut style are picked from live SVG sample pieces (`samplePieceSvg`).
  - Knobs per edge and rotation are switches or selects.
  - The picture preview overlays the actual cut lines (`puzzleOutlineSvg`).
  - Non-hosts see a read-only version.
- **`/dev/jigsaw`** gains knob, knobs per edge, cut and rotation controls, all kept in the URL.

### Docs

- `.env.example` files, README ("Jigsaw pictures and settings") and DEPLOY.md (Vercel and Render variables, a smoke-test line and a troubleshooting row).
- `render.yaml` gets the three `CLOUDINARY_*` keys and `packages/jigsaw-core/**` in `buildFilter`.
- `.gitignore` gets `apps/web/posters-src/`.

## 2. Files

**New**

- `scripts/prepare-posters.mjs`
- `apps/web/public/posters/thumbs/{city,forest,sunset}.jpg`
- `packages/shared/src/poster-manifest.ts` (generated) and `packages/shared/src/uploads.ts`
- `packages/jigsaw-core/src/`: `cuts.ts`, `rotation.ts`, `preview.ts`, `edges/knobs.ts`, `edges/shoulders.ts`, `edges/warp.ts`
- `packages/jigsaw-core/test/`: `shapes.test.ts`, `rotation.test.ts`, `geometry.ts`
- `apps/game-server/src/cleanup/tempImages.ts`
- `apps/game-server/test/temp-images.test.ts`, `apps/game-server/test/room-uploads.test.ts`
- `apps/web/app/api/uploads/sign/route.ts`, `apps/web/lib/cloudinary.ts`
- `apps/web/games/jigsaw/`: `image-picker.tsx`, `settings-previews.tsx`, `upload-photo.ts`, `rotate-handle.tsx`
- `docs/milestones/M10-posters-uploads-settings-report.md` (this report)

**Changed**

- `package.json` (the `posters:prepare` script and `sharp`), `pnpm-lock.yaml`, `.gitignore`, `render.yaml`, `README.md`, `DEPLOY.md`
- `apps/web/public/posters/{city,forest,sunset}.jpg` (re-cut to 4:3 or 3:4 at 1600 px)
- `packages/shared/src/`:
  - `posters.ts` (built from the manifest, adds `thumb` and `firstPoster()`)
  - `index.ts`, `events.ts`
  - `schemas/jigsaw.ts` (upload schema, `jigsawUnplayableReason`)
  - `schemas/jigsaw-events.ts` (rotation)
  - `schemas/socket.ts` (`hostNotice`)
- `packages/jigsaw-core/src/`:
  - `generate.ts` (rewritten around shared edges, cuts and start rotations)
  - `board.ts`, `snap.ts`, `scatter.ts`, `path.ts`, `types.ts`, `index.ts`, `errors.ts`
  - `edges/registry.ts`, `edges/types.ts`, `edges/classic.ts`
- `packages/jigsaw-core/test/generate.test.ts`
- `apps/game-server/`:
  - `package.json` (`cloudinary`), `.env.example`
  - `src/env.ts`, `src/index.ts`
  - `src/rooms/RoomManager.ts`, `src/rooms/room-db.ts`
  - `src/games/jigsaw/JigsawGame.ts`
  - `test/jigsaw-game.test.ts`
- `apps/web/`:
  - `package.json` (`cloudinary`, `heic-to`), `.env.example`, `next.config.ts`
  - `lib/rooms.ts`, `store/jigsaw-store.ts`
  - `components/room/lobby.tsx`, `components/room/results-screen.tsx`
  - `games/jigsaw/`: `board.tsx`, `piece-node.tsx`, `overlays.tsx`, `settings-panel.tsx`, `use-jigsaw-sync.ts`, `build-puzzle.ts`
  - `app/dev/jigsaw/sandbox.tsx`

## 3. Manual steps for you

Run these in PowerShell at the repo root:

1. `corepack pnpm install`: adds sharp, cloudinary and heic-to.
2. Optional: put your own poster photos in `apps/web/posters-src\` and run `corepack pnpm posters:prepare`. See deviation 2.
3. The Cloudinary keys are already in `apps/web/.env.local` and `apps/game-server/.env`. Keep the three values identical in both files.
4. Restart `corepack pnpm dev`.
5. When you deploy: add `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` on **both** Vercel and Render (DEPLOY.md steps 2 and 3).

There is no schema change this time, so `db:push` isn't needed.

## 4. How to test it yourself (PowerShell)

1. Run `corepack pnpm test`, `corepack pnpm typecheck`, `corepack pnpm lint` and `corepack pnpm build`.
2. Live Cloudinary check (prints no keys; it deletes everything it uploads):

   ```powershell
   cd apps\game-server
   npx tsx --conditions=react-server .turbo\m10-cloudinary-check.mts
   cd ..\..
   ```

   It signs and uploads a portrait test photo, checks the game server accepts it and refuses it for another room, and refuses a forged id and an outside id. It also loads the `c_fill` URL with CORS, deletes the photo, waits for the original and transformed URLs to return 404, and runs the sweeper with a 4 s interval on two more uploads.
3. Run `corepack pnpm dev` and open http://localhost:3000 as two Google test users (normal and Incognito windows).
4. **Picker:** create a Co-op Jigsaw room. As host, click Forest, then Sunset. The other window's picker and cut-line preview follow live, and its tiles can't be clicked.
5. **Shapes:** click each knob shape and cut style and watch the sample pieces and the preview. Set 2 knobs per edge and turn rotation on.
6. **Upload from a phone photo:** open the room on your phone (or send a portrait HEIC photo to the PC) and choose **Upload photo**. You'll see Preparing, then Uploading %, then Checking.
   - Both screens show the photo upright as a 3:4 picture.
   - Cloudinary → Media Library → `playroom/temp` holds one file.
7. **Swap:** pick a poster. The terminal shows `[temp-images] deleted … (image swapped …)` and the file is gone from the Media Library. Upload again.
8. **Play:** start the game.
   - Pieces start turned. Turn one with the round handle, with right-click, and with R. The other window sees each turn.
   - A turned piece won't lock in place, and two pieces only join when they're turned the same way.
   - Finish the puzzle (12 pieces is quickest).
9. **After the game:**
   - The terminal shows `deleted … (game over …)` and the file is gone from the Media Library.
   - Its URL (copy it from the Network tab before finishing) returns 404.
   - In `corepack pnpm db:studio`, `Room.settings.image` has no url or publicId.
10. **Play again:** the picture is back to City and the host sees "Pick a new photo or poster".
11. **Abandon:** upload, then have everyone leave. After 10 minutes the room closes (set `EMPTY_ROOM_CLOSE_MS=15000` in `apps/game-server/.env` to make it quicker) and the log shows `deleted … (room closed …)`.
12. **Sweep:** with `TEMP_SWEEP_INTERVAL_MS=20000` and `TEMP_MAX_AGE_MS=60000` in `apps/game-server/.env`, an upload left in a lobby is deleted after about a minute and a half (`(sweep)` in the log). Remove both lines afterwards.
13. **Forged upload:** in the browser console of the host's room (the M8 snippet), send `s.emitWithAck("room:settings", { ...settings, image: { source: "upload", url: "https://evil.example.com/x.jpg", publicId: "playroom/temp/forged" } })`. The answer is `{ ok: false, error: "That photo doesn't exist" }`.
14. **`/dev/jigsaw`:** try every knob, cut and knobs-per-edge combination with rotation on and off.
15. **Peanut weave:** pick "Peanut weave" in the lobby (or `/dev/jigsaw`). The pieces are long wavy peanuts, half laid across and half down. Turn on rotation and join a piece laid across to one laid down at each of the four turns.

## 5. Suggested commit message

```text
feat(jigsaw): add poster picker, temporary Cloudinary uploads, knob and cut styles, and piece rotation
```

## 6. Differences from the doc or brief, and why

1. **The game server holds the Cloudinary keys and does the deleting.** The doc has only the web app talking to Cloudinary. But the game server is the one that sees game over, image swaps, room closes and restarts, and the hourly sweep needs a long-running process. Vercel signs uploads; Render verifies and deletes them. The same three variables go on both.
2. **`apps/web/posters-src/` doesn't exist on the PC,** so `posters:prepare` used `apps/web/posters-originals/` (as the coordinator said).
   - That gives 3 posters, not the doc's 10–12. Drop more photos into `posters-src\` and run the script again.
   - The slugs changed from `city-lagoon`, `forest-trail` and `sunset-sky` to `city`, `forest` and `sunset`, because the slugs now come from file names. Old room settings with the old slugs fall back to the default poster.
3. **`public_id` is set explicitly** to `playroom/temp/<code>_<random>` instead of `folder=playroom/temp/`. That way the browser can't choose a name, and the id tells you which room uploaded it. On accounts with dynamic folders, `asset_folder` is also signed so the file shows in the `playroom/temp` folder.
4. **`Room.settings` is written to Neon three more times:** at game over, room close and restart, to clear the deleted upload's url and publicId, as the brief asks. These are existing write points (game end and room close), not per-move writes, so rule 5 holds. The upload never gets a row of its own (rule 6).
5. **New socket events and fields:**
   - `piece:rotate` and `piece:rotated`
   - `r` on each piece in `jigsaw:state` and `jigsaw:init`, and `rotation` on the state
   - `hostNotice` on `RoomState`
   - `width` and `height` on the upload image schema
   - the `game:over` jigsaw `imageUrl` is `""` for uploads (the photo is already deleted)
6. **Uploaded puzzles are always 1600×1200 or 1200×1600** (`c_fill`), so every client cuts the same puzzle no matter what size the phone photo was.
7. **Server-side size cap of 3 MB.** The browser targets under 2 MB; the extra 1 MB allows for Cloudinary's re-encoding.
8. **`heic-to` (LGPL-3.0)** was added to the web app for HEIC conversion. Chrome and Firefox can't decode HEIC themselves. It's a dynamic import, so it only downloads when someone picks a HEIC file.
9. **Rotation "around the group centre"** uses the centre of the group's cells. While dragging, a turn rotates only the dragged piece and its group around that piece, so the group doesn't jump away from the pointer.
10. **Knobs on 2-per-edge, random-cut or sharp-cornered edges are smaller** than on a plain grid. They're limited so pieces never overlap themselves. This was checked by the self-intersection and area tests for all 30 combinations.
11. **Upload tile wording:** the tile says "Upload photo" (its accessible name is "Upload from gallery") and the note "Uploaded photos are deleted when the game ends" sits under the grid. The full wording didn't fit a thumbnail-sized tile.
12. **`packages/jigsaw-core/src/edges/classic.ts` is kept** even though `knobs.ts` now holds the shared helpers. Files can't be deleted in the Windows folder from here.
13. **Peanut weave is a knob style, and its pieces are two cells.** The brief lists five knob styles; this sixth one came from your review photo. `Piece.edges` is now a list per side (one entry for normal pieces), which is a type change inside `packages/jigsaw-core`. The engine and both apps were updated together. With the weave, "knobs per edge 2" gives two humps per cell instead of one, and the piece count is rounded to whole 2 × 2 blocks (for example, 100 requested gives 96).
14. **Chat bubbles (asked for during review, not in the M10 brief):** room chat now looks like a messaging app. Your messages are on the right in dark bubbles, and everyone else's are on the left in grey bubbles, with the sender's name shown once per run of messages. Only `components/room/chat-panel.tsx` changed.
15. **Pre-existing, not M10:** opening a brand-new room logs a React hydration warning (#418) from the video-call pre-join panel (`LobbyCall` → `PreJoin`). It also happens for Click Race rooms, and M10 didn't touch that code. It's harmless (React re-renders the panel) but worth a look in a later milestone.

## Verification

**In the cloud copy (Linux, local PostgreSQL 16, production builds of both apps)**

- `pnpm test` passes: **181 jigsaw-core tests and 57 game-server tests.** `pnpm typecheck`, `pnpm lint` and `pnpm build` pass.
- The jigsaw-core tests cover:
  - all 30 knob × cut × knobs-per-edge combinations on 3 image sizes × 4 seeds. Each neighbour shares the identical edge, no outline self-intersects, and the piece areas sum to the image area.
  - determinism, peanut pinch, round circularity, square straightness, mixed variety, and the 1/3 and 2/3 knob positions
  - grid, wavy and random corner rules, and knobs following the curve's normal
  - start rotations, scatter clearance, turning single pieces and groups, placing only at 0, joining only at equal rotation, and snapshot/restore
  - peanut weave: the 36-combination fit matrix includes it, and every puzzle covers the whole image. Pieces are two cells in alternating 2 × 2 blocks, no cut is made inside a piece, and the humps alternate. Mixed across/down neighbours join exactly at all four turns (checked by mapping a point on the shared cut through both pieces), a joined pair stays fitted through four group turns, and a weave piece places only upright.

  A scratch run over 16 extra seeds found no failures.
- The game-server tests cover:
  - verify accepts a real-shaped upload and refuses forged ids, other rooms, wrong folders, wrong formats, oversize files and outside URLs
  - delete is logged and doesn't throw
  - the sweep deletes only files older than the max age
  - the room flow: upload, swap deletes the old photo, game over deletes it and clears settings, Play again resets to City with the notice, room close deletes, a restart deletes leftovers, and an upload is refused at room create
  - rotation: rate limit, placed or held pieces refused, and broadcasts
- **Two-player browser test** (puppeteer, two signed-in users, real game server): **23/23 checks pass**, and **22/22** with peanut weave plus rotation (the weave run skips the two-knob setting).
  - The picker syncs live, and non-hosts can't pick or upload.
  - Previews and the cut overlay render.
  - The sign route refuses non-hosts, a forged upload is refused, and an upload at room create is refused.
  - Peanut, 2 per edge, random cuts and rotation start correctly, with seeded turns drawn.
  - Right-click, R and the handle each turn a piece on both screens.
  - A turned piece doesn't lock, and the same piece turned back to 0 places and locks on the other screen.
- **Visual check:** `/dev/jigsaw` with all 30 combinations assembled (rotation on, every piece moved to its spot). Every picture is whole with no gaps or overlaps (`shape-combos-assembled.png` in the M10 project files).
- Posters: City 447 KB, Forest 461 KB, Sunset 75 KB. All are under 500 KB.

**On Windows**

- The changed files were copied into the folder and checked byte for byte. Before overwriting, every original was confirmed unchanged since the snapshot. CRLF line endings are kept on the 13 files that had them.
- **Not yet run on Windows:** install, test, typecheck, lint, build, `posters:prepare`, and the live Cloudinary check (step 2 of section 4). This thread couldn't start a Remote Control session, and neither the cloud copy nor the device's Linux VM can reach Cloudinary.
- **First live run (by you):**
  - It failed with `401 cloud_name mismatch`, because `CLOUDINARY_CLOUD_NAME` held the product environment's name instead of the cloud name.
  - It also showed that the Cloudinary SDK's error objects carry the API key and secret (`request_options.auth`), and the loggers printed them whole. Fixed: `tempImages.ts`, `lib/cloudinary.ts` and the check script now log only the HTTP code and message (`cloudinaryErrorText`). A new test proves the key and secret never reach a log line (game-server tests: 57).
  - The API secret from that run must be regenerated in Cloudinary.
- So these are **not yet verified with your real Cloudinary account:**
  - a real upload, including a real phone HEIC
  - the Admin API check
  - deletion with the URL returning 404
  - the sweep against Cloudinary

  The same code paths are covered by the unit tests with a fake Cloudinary store.
