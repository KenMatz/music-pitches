# Status

Progress against the milestones in [DESIGN.md §8](DESIGN.md#8-milestones). An item is checked once it's built and verified.

Live app: https://kenmatz.github.io/music-pitches/

## M1 — "It plays" ✅ (2026-12-06)

- [x] Vite + React + TypeScript scaffold
- [x] Deployed to static hosting (GitHub Pages, auto-deploy on push to `main`)
- [x] Installable and works offline (PWA)
- [x] Songs stored on the device (IndexedDB via Dexie)
- [x] Library: list, search, add, edit, delete
- [x] Song editor with text note entry and parsing
- [x] Playback: pitch-pipe tones one at a time, then the spoken title
- [x] Tap again to stop
- [x] Backup export and import (JSON)
- **Acceptance**
  - [x] Desktop browser (Windows 11): install, add a song, hear notes then title, works offline, backup round-trips
  - [x] Android phone (Galaxy S25): same checks
  - [ ] iPhone: same checks, plus the silent-switch check. *Postponed by choice; see DESIGN.md §7 for the open iOS risks.*

## M2 — "Rehearsal-ready" (2026-12-06; done except the "say it like" check, postponed)

- [x] Piano keyboard synced with the text field (88 keys, scrollable, ♭/♯ spelling, ⌫ remove last)
- [x] Note chips: tap to preview, drag to reorder (press and hold on touch), ◀ ▶ move buttons, part labels, delete
- [x] Preview of the whole sequence from the editor
- [x] "Say it like" field
- [x] Voice test button
- [x] Settings: voice, speech rate, note duration, gap between notes (plus test playback and reset)
- [x] Persistent storage request (on first save)
- [x] iOS "Add to Home Screen" hint (iPhone/iPad Safari only; dismissible)
- [x] Backup reminder ("Back up now" / "Later" snoozes 3 days)
- **Acceptance**
  - [x] Enter a four-part song using only the keyboard (desktop and Galaxy S25)
  - [x] Voice picker lists and uses the device's voices (Galaxy S25)
  - [ ] Fix a mispronounced title with "say it like". *Postponed by choice; passes in automated browser tests, still needs a by-ear check on a phone.*

## M3 — "Concert-ready" ✅ 2026-12-07

- [x] Set lists: create, rename, reorder (drag handle or ▲ ▼), remove, delete; Songs / Set lists tabs on the main screen
- [x] Deleting a song removes it from its set lists, after a confirmation that names them
- [x] Performance mode: focus view with Prev / Next and an "Up next" list
- [x] Screen stays on (wake lock, re-acquired when you return to the app)
- [x] Dark, high-contrast theme in performance mode
- [x] Optional auto-advance (Settings → Performance mode; stopping a song doesn't advance)
- [x] Touch guards: "Hold to exit" button; the system Back gesture stays in performance mode; Esc asks first
- [x] Mute warning: sound-check tone on entering, with "Play tone again" / "Sound is OK"
- [x] Keyboard and pedal shortcuts: Space/Enter play or stop, → ↓ PageDown next, ← ↑ PageUp previous
- [x] Share sheet for backup export on phones and tablets (plain download on desktop)
- **Acceptance**
  - [x] Run a full mock concert from a set list using only Next and play; the screen never sleeps (Galaxy S25: mock concert, Back-gesture guard, Hold to exit, share-sheet backup)
  - [ ] Bluetooth page-turner pedal on a real device. *Not tested: no pedal on hand. The pedal keys pass in automated browser tests.*

## Testing

- [x] Browser checks for all three milestones kept in the repo (`e2e/`, `npm run e2e`): 108 checks pass locally and on the live site (2026-12-07)
- [x] Browser checks run in CI on every push and pull request; a failure blocks the deploy (2026-12-08)
