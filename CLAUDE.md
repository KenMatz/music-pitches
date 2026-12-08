# CLAUDE.md

A starting-pitch PWA for a cappella groups: tap a song, hear its starting notes one at a time, then hear its title spoken.

## Read first
- **[DESIGN.md](DESIGN.md) is the source of truth** for behavior, the data model, and milestones. Read it before adding features or changing behavior. If a change conflicts with it, ask the user, then update DESIGN.md along with the code.
- Build in milestone order (M1 → M2 → M3). Don't start a later milestone's features early.
- **Keep [STATUS.md](STATUS.md) current.** Check off each item (`- [x]`) as soon as it's built and verified, in the same commit as the work. Mark a milestone ✅ with its date when every item is done. Leave an item unchecked with a short note if it's postponed.
- At the end of each milestone, commit and push. Pushing to `main` deploys to GitHub Pages; watch the Actions run and check the live site.

## Stack
React + TypeScript (strict) + Vite, `vite-plugin-pwa`, Dexie (IndexedDB), Web Audio API, Web Speech API, dnd-kit. No backend, no accounts. Everything runs offline after the first load.

## Conventions
- Keep audio, speech, storage, and note parsing in plain TS modules, separate from React components, so they can be tested and reused if the app is wrapped with Capacitor later.
- Tones are pluggable functions in a registry (see DESIGN.md §5.2). Don't hard-code a single tone.
- Pitches use scientific pitch notation (middle C = C4). Keep the user's spelling (Bb vs A#) for display.
- Never break the export format without bumping `formatVersion` and adding a migration.
- Unit-test note parsing, pitch → frequency conversion, and import/export validation.
- Audio and speech behave differently on iOS Safari. Treat iOS as a first-class target and note anything that needs testing on a real device (DESIGN.md §7).

## Commands
- `npm run dev`: dev server with hot reload
- `npm test`: unit tests (Vitest)
- `npm run typecheck`: TypeScript only
- `npm run build`: type check and production build into `dist/` (includes the service worker)
- `npm run preview`: serve `dist/` locally. Use this to test offline and install behavior, which dev mode doesn't cover.
- `npm run e2e`: browser checks for every milestone (Playwright, headless Chromium) against `npm run preview` on :4173. Build and start the preview first. `npm run e2e:live` runs them against the live site; `node e2e/m3.mjs <url>` runs one milestone. First time on a machine: `npm run e2e:install` downloads Chromium.
- `node scripts/make-icons.mjs`: regenerate the icons in `public/`

The user's `~/.npmrc` sets `bin-links=false`, so `node_modules/.bin` doesn't exist. The npm scripts call each tool's entry file directly (e.g. `node node_modules/vite/bin/vite.js`). Keep new scripts in that form, and don't change the user's npm config.

## Layout
- `src/lib/`: framework-free modules: `notes` (parsing, pitch math), `noteEdit` (note-list edits), `keyboard` (piano layout), `tones` (tone registry), `speech`, `player` (playback sequencing), `db` (Dexie: songs, set lists, settings), `backup` (export/import), `safety` (backup reminder, persistent storage, iOS install hint), `setlist` (set-list helpers, performance shortcuts), `wakeLock`
- `src/components/`: React screens and parts (`Library`, `SongEditor`, `PianoKeyboard`, `NoteChips`, `SettingsScreen`, `BackupPanel`, `Banners`, `SetLists`, `SetListEditor`, `Performance`)
- `src/usePlayback.ts`, `src/useSettings.ts`: React hooks over the shared player and live settings
- `src/backupActions.ts`: backup file kept ready in memory, so the share sheet opens straight from the tap (Safari requires a user gesture)
- `e2e/`: browser checks, one script per milestone (`m1.mjs`, `m2.mjs`, `m3.mjs`), plus `run.mjs` to run them all. They fake the speech engine and log audio oscillators so playback order can be checked. Screenshots and downloads go to `e2e/out/` (ignored by git). When a feature changes, update its checks; add an `m4.mjs` for a new milestone and list it in `run.mjs`. CI runs them on every push and pull request, against the subpath build that gets deployed; a failure blocks the deploy, and the screenshots are attached to the failed run as `e2e-output`. To test a subpath build locally, set `BASE_PATH` for both `build` and `preview`.
- DB schema changes: add a new `this.version(n)` in `db.ts`; never edit an existing version. Test that older data survives the upgrade.
