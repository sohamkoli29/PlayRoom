# Milestone 7 report: Jigsaw core (single player)

## 1. What was built

- **`packages/jigsaw-core`**: pure TypeScript with no DOM, React or Node APIs, so both apps can use it.
  - A seeded RNG (mulberry32).
  - `gridFor()` picks the grid.
  - `generatePuzzle()` builds the pieces, the shared edges and the seeded scatter.
  - An edge-shape registry. `classic` is built. `peanut`, `round`, `square` and `mixed` are stubs that throw "… is coming in Milestone 10".
  - `piecePath()` returns path commands, with `tracePath()` for canvas or Konva and `toSvgPath()` for SVG.
  - Snapping helpers: `isNearCorrect()`, `findJoinableNeighbours()` and `snapToleranceFor()`.
  - 27 Vitest tests.
- **Posters**: your three new photos are cropped and compressed to the doc's limits and listed in `lib/posters.ts`. The full-size originals are kept in a git-ignored folder.
- **Jigsaw client** (react-konva) and a Zustand store:
  - One Stage transform over board units, with wheel and pinch zoom, drag-to-pan and Fit to screen.
  - A board frame with an optional ghost image.
  - Each piece is a cached, clipped Group with an outline.
  - Drag brings a piece or group to the top. A drop near the right spot snaps and locks it with a glow. Neighbours dropped next to each other join and move as a group.
  - A progress counter with a timer, and a finish card.
- **`/dev/jigsaw`** sandbox: signed-in only and not linked anywhere.
  - Controls for seed, poster, pieces (12–300), ghost image, New seed and Debug (shows piece ids and +/− tab markers).
  - The settings live in the URL, so a reload gives the same puzzle.
- **Registry**: `jigsaw` is registered and renders the single-player board from the room's settings. The game server still refuses to start a jigsaw game, so rooms are unchanged until M8.

## 2. Files

**New**
- `packages/jigsaw-core/src/`: `rng.ts`, `grid.ts`, `types.ts`, `errors.ts`, `generate.ts`, `scatter.ts`, `path.ts`, `snap.ts`, `edges/types.ts`, `edges/classic.ts`, `edges/registry.ts`
- `packages/jigsaw-core/test/generate.test.ts`, `test/snap.test.ts`, `vitest.config.ts`
- `apps/web/games/jigsaw/`: `board.tsx`, `piece-node.tsx`, `board-hud.tsx`, `viewport.ts`, `use-html-image.ts`, `build-puzzle.ts`, `jigsaw-game.tsx`
- `apps/web/store/jigsaw-store.ts`
- `apps/web/app/dev/jigsaw/page.tsx`, `sandbox.tsx`
- `apps/web/posters-originals/` (git-ignored; your original full-size photos)

**Changed**
- `packages/jigsaw-core/src/index.ts`, `package.json` (vitest, `test` script), `tsconfig.json`
- `apps/web/public/posters/city.jpg`, `forest.jpg`, `sunset.jpg`: resized copies
- `apps/web/lib/posters.ts`: three posters plus `posterOrDefault()`
- `apps/web/games/registry.ts`: jigsaw entry
- `apps/web/next.config.ts`: transpiles `@playroom/jigsaw-core`
- `apps/web/package.json`: konva, react-konva, jigsaw-core
- `packages/shared/src/schemas/jigsaw.ts`: `DEFAULT_POSTER_SLUG` is now `city-lagoon`
- `package.json` and `turbo.json`: `pnpm test`
- `.gitignore`: `apps/web/posters-originals/`
- `README.md`: `pnpm test` row
- `pnpm-lock.yaml`

## 3. Manual steps for you

- Run `pnpm install` once, because konva, react-konva and vitest are new. No accounts or env vars are needed.
- Optional: commit the resized posters only. `posters-originals/` is git-ignored, and you can delete it if you have the photos elsewhere.

## 4. How to test it yourself

1. `pnpm install`, then `pnpm test` (27 tests), then `pnpm dev`.
2. Sign in and open http://localhost:3000/dev/jigsaw. It picks a seed and puts it in the URL.
3. Set pieces to 12, 48 and 300 and check the knobs fit with Debug on. Each + should face a − on the neighbour.
4. Reload: the same seed gives the same puzzle and layout.
5. Drag a piece near its ghost spot: it snaps, glows and stops dragging, and the counter goes up.
6. Off the board, drop two true neighbours side by side: they join. Drag one and both move. Drop the group on its spot: all of it locks.
7. Use the wheel to zoom at the cursor, drag empty space to pan, and press Fit to screen.
8. Chrome DevTools device mode: one finger drags a piece or pans, and two fingers pinch-zoom.
9. Finish a 12-piece puzzle: "Puzzle complete!" shows the time and a New puzzle button.

## 5. Suggested commit message

```text
feat(jigsaw): add seeded jigsaw-core generator and single-player Konva board
```

## 6. Differences from the doc or brief, and why

1. **mulberry32 instead of `seedrandom`.** The brief allowed either. It's 20 lines with no dependency and gives the same output in Node and every browser.
2. **The piece count is approximate.** The doc says the grid matches the image's aspect ratio, so 48 on the 16:9 poster gives 9 × 5 = 45, while the 3:4 posters give exactly 48. The sandbox shows the real count, for example "9 × 5 = 45 pieces".
3. **Snap tolerance is `max(15, 10% of a cell)` board units**, not a flat 15. On a 12-piece puzzle a cell is about 500 px, so 15 px is under 4 screen pixels when zoomed out. `isNearCorrect` still defaults to 15, and the same `snapToleranceFor()` will run on the server in M8.
4. **`findJoinableNeighbours(puzzle, group, positions, tolerance)`** takes the puzzle as its first argument, because it needs to know which pieces are neighbours.
5. **Posters were cropped and resized** to the doc's 16:9 and 3:4 ratios and kept under 500 KB:
   - City Lagoon: 2048×1152, 483 KB
   - Forest Trail: 1200×1600, 477 KB
   - Sunset Sky: 1536×2048, 199 KB

   The originals (up to 8192 px and 7.8 MB) were too big for the repo and for canvas memory on phones. The default poster slug changed from the never-shipped `mountain-lake` to `city-lagoon`. Unknown slugs fall back to the default.
6. **Two knobs per edge and the wavy and random cuts** throw the same clear "Milestone 10" error as the stub shapes. The data model already supports them: shared corners and per-edge segments.
7. **No numbered test-pattern image** was generated, because `public/posters/` wasn't empty. Debug mode's piece ids do that job.
8. **Still open from M6:** the doc's "snapshot board state to Neon every 60 s" conflicts with the no-per-move-writes rule. This needs a decision before M8.

## Screenshot description: 48-piece board (`/dev/jigsaw?seed=12345&poster=city-lagoon&pieces=48`)

- **Top of the page:** a control bar with Seed 12345, New seed, the City Lagoon poster, Pieces 48, Ghost image on, Debug off, and "9 × 5 = 45 pieces" on the right.
- **Board:** a grey area with a white board frame in the centre. Inside the frame is a faint, washed-out ghost of the aerial city and lagoon photo.
- **Pieces:** all 45 classic-knob pieces sit in a tidy one- to two-piece-deep ring around the frame. None touch the frame, and each shows its piece of the photo.
- **Overlays:** "0 / 45 placed 0:01" at the top left, and zoom out, zoom in and Fit to screen buttons at the top right.

## Verification

- In the cloud copy, on Linux:
  - `pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm build` all pass.
  - Browser checks ran on a production build in headless Chrome, signed in with a locally minted test session (no Google account was used).
  - **Snap and lock:** a drop 10 px off snapped to (0, 0) and the piece stopped dragging.
  - **Join:** a neighbour dropped (10, −7) off joined at exactly 512 px apart.
  - **Group drag:** after the join, the pair moved together.
  - **Group snap:** dropping the group near its spot locked 2 more pieces.
  - **Finish:** completing all 12 pieces showed the finish card.
  - **Same seed:** a 300-piece reload gave identical positions (hash matched).
  - **300-piece drag:** median and 95th-percentile frame time were both 16.7 ms (60 fps), measured with software rendering.
  - **Wheel:** zoom went from 0.237 to 0.275 scale, then Fit returned to 0.237.
  - **Touch (Pixel 7 emulation):** a one-finger piece drag moved it exactly (60, 40). A one-finger pan on empty space moved the view. A two-finger pinch zoomed from 0.092 to 0.267.
  - **Access:** signed-out visits redirect to `/login`.
- On your Windows machine (PowerShell, corepack pnpm): `pnpm install`, `pnpm test` (27 passed), `pnpm typecheck`, `pnpm lint` and `pnpm build` all pass. `next start` served `/dev/jigsaw` as a 307 redirect to `/login` when signed out.
- Note: under `next start` (not `next dev`), Auth.js logs `UntrustedHost` unless `AUTH_TRUST_HOST=true` is in `apps/web/.env.local`. This predates M7. Add it only if you want to sign in on a local production build.
- **Not tested:** a real Google sign-in on `/dev/jigsaw`, and real-phone touch and fps. Device mode is an emulation.
