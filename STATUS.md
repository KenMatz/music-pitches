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

## M3 — "Concert-ready"

- [ ] Set lists: create, rename, reorder, delete (removing a song removes it from set lists, with confirmation)
- [ ] Performance mode: focus view with Prev / Next
- [ ] Screen stays on (wake lock)
- [ ] Dark, high-contrast theme in performance mode
- [ ] Optional auto-advance
- [ ] Touch guards when leaving performance mode
- [ ] Mute warning
- [ ] Keyboard and pedal shortcuts
- [ ] Share sheet for backup export
- **Acceptance**
  - [ ] Run a full mock concert from a set list using only Next and play (or a Bluetooth pedal); the screen never sleeps
