# Music Pitches — Design

A starting-pitch app for a cappella groups. The user saves songs with their starting pitches. Tapping a song plays the pitches one at a time, then speaks the song's title.

Status: M1 and M2 done (2026-12-06). M3 built and deployed (2026-12-06); waiting on device check. Progress is tracked in [STATUS.md](STATUS.md).

Live: https://kenmatz.github.io/music-pitches/ (every push to `main` deploys).

M1 device testing: passed on Windows 11 desktop and an Android phone (Galaxy S25): playback, offline, backup round-trip. **Not yet tested on iPhone.** The open iOS risks in §7 (speech after tones, silent switch) remain unverified.

---

## 1. Goals and non-goals

**Goals**
- Give starting pitches quickly and reliably, in rehearsal and on stage.
- Run on desktop, iPhone/iPad, and Android from one codebase.
- Work fully offline after the first load.

**Non-goals (for now)**
- Accounts, servers, or cloud sync.
- Transposition. To change a song's pitches, edit its notes.
- Group collaboration. The design keeps a path open for sharing later (see §9).

## 2. Users and usage

- **Personal tool.** One person, usually the director or pitch-giver, owns the library on their own device(s).
- **Rehearsal:** search the library, tap a song.
- **Concert:** open a set list in performance mode, tap "Next" through the program.

## 3. Platform and stack

| Concern | Choice |
|---|---|
| App type | Progressive Web App (installable, offline) |
| UI | React + TypeScript + Vite |
| PWA | `vite-plugin-pwa` (service worker, manifest, offline cache) |
| Storage | IndexedDB via Dexie |
| Tones | Web Audio API (synthesized, no audio files) |
| Speech | Web Speech API (`speechSynthesis`) |
| Drag-reorder | dnd-kit |
| Hosting | Static hosting (GitHub Pages / Netlify / Cloudflare Pages). Pick at deploy time. |
| Later, if needed | Capacitor (iOS/Android native wrappers), Tauri (desktop) |

Why a PWA first: it's the fastest route to every platform, has no app-store cost or review, and installs from a URL. Wrap with Capacitor only if real use shows iOS audio quirks or the lack of a store listing are a problem.

## 4. Data model

```ts
// Pitches use scientific pitch notation: middle C = C4.
interface Note {
  pitch: string;      // canonical form, e.g. "Bb2", "F#4", "C4"
  label?: string;     // optional part label, e.g. "Tenor", "Bass"
}

interface Song {
  id: string;         // uuid
  title: string;      // shown in the UI
  sayAs?: string;     // optional pronunciation override for speech
  notes: Note[];      // ordered; play order = array order; length >= 1
  createdAt: number;  // epoch ms
  updatedAt: number;
}

interface SetList {
  id: string;
  name: string;       // e.g. "Spring Concert 2027"
  songIds: string[];  // ordered; a song may appear in many set lists
  createdAt: number;
  updatedAt: number;
}

// Stored as one row in the IndexedDB `settings` table (schema v2).
// Not included in backup files.
interface Settings {
  toneId: "pitchpipe";        // more tones later (sine, piano, organ)
  noteDurationMs: number;     // default ~1200
  noteGapMs: number;          // default ~250
  voiceURI?: string;          // chosen speechSynthesis voice
  speechRate: number;         // default 1.0
  autoAdvance: boolean;       // performance mode: advance after playback
  blackKeySpelling: "flat" | "sharp"; // editor keyboard
  lastBackupAt?: number;
  lastChangeAt?: number;      // drives backup reminders
  backupReminderSnoozedUntil?: number;
  installHintDismissed?: boolean;
}
```

### Export / backup file format

```json
{
  "app": "music-pitches",
  "formatVersion": 1,
  "exportedAt": "2026-12-06T12:00:00Z",
  "songs": [ ... ],
  "setLists": [ ... ]
}
```

- One format serves both backup and the future group sharing (§9).
- Import must validate the file and offer **Replace all** or **Merge** (match on `id`; for conflicts the newer `updatedAt` wins).
- `formatVersion` allows migrations later.

## 5. Features

### 5.1 Playback (the core)
1. Play each note **one at a time**, in order, with the pitch-pipe tone.
2. Then **speak the title** (`sayAs` if set, otherwise `title`).
- Tapping while playback runs **stops** it. Tapping again replays from the start.
- Tuning is fixed at A4 = 440 Hz, equal temperament. MIDI → frequency: `440 * 2^((midi - 69) / 12)`.

### 5.2 Tone: synthesized pitch pipe
- Additive synthesis: a fundamental plus several harmonics (reed or harmonica character), with a short attack and release so notes don't click.
- Overtones matter: phone speakers barely reproduce low fundamentals (Bb2 ≈ 117 Hz), and harmonics let the ear perceive the pitch.
- Design each tone as a small pluggable function (`(ctx, freq, start, duration) => void`) behind a registry, so more tones can be added later.

### 5.3 Speech
- `speechSynthesis` with the user-selected voice and rate (Settings).
- A per-song `sayAs` field fixes mispronunciations, e.g. title "Ubi Caritas", say as "OO-bee KAH-ree-tahs".
- A "Test voice" button in Settings and in the song editor.
- Later option: record your own voice for each song (adds audio storage and complicates export).

### 5.4 Note entry (song editor)
- A **text field** and a **compact, scrollable piano keyboard**, kept in sync on one note list.
- Forgiving text parsing: `Bb2`, `B♭2`, `bb2`, `A#3`, `a#3`, separated by spaces or commas. Show a hint: "middle C = C4". Flag invalid tokens inline.
- A note with no octave defaults to octave 4, and the app shows that it did.
- Notes appear as **chips**: tap to preview, drag to reorder, edit or remove a label, delete.
- Tapping a keyboard key plays the note and appends it.
- A **▶ Preview** button plays the whole sequence plus the title.
- Keep the user's spelling (Bb vs A#) for display.
- Part labels belong to a position in the list. Editing the text keeps each slot's label; dragging or ◀ ▶ moves a note together with its label.
- Touch drag starts with press-and-hold (250 ms) so swiping still scrolls the page.

### 5.5 Library
- One searchable list of all songs (search matches title and sayAs).
- Add, edit, duplicate, delete (with confirmation).

### 5.6 Set lists
- Named, ordered selections of library songs. Drag to reorder. The same song can be in several lists.
- Deleting a song removes it from every set list, after a confirmation that names the lists affected.
- A song appears at most once in a set list. Set-list edits save as you go (no Save button).

### 5.7 Performance mode
- **Focus view:** one large card for the current song (title and notes). Tap the card to play or stop.
- Large **◀ Prev / Next ▶** buttons. Upcoming songs listed underneath, smaller.
- **Screen stays on** (Screen Wake Lock API). Re-acquire it when the page becomes visible again.
- **Dark, high-contrast theme** in this mode.
- **Optional auto-advance** to the next song after playback (setting).
- **Touch guards:** leaving performance mode needs a deliberate action (e.g. a long-press or a confirm), so a stray touch doesn't drop out of the set.
- **Mute warning:** on entry, play a short soft tone and remind the user to check the silent switch and volume. iOS mutes web audio when the silent switch is on (see §7).
- **Keyboard and pedal shortcuts:** Space/Enter = play or stop, →/↓/PageDown = next, ←/↑/PageUp = previous, Esc = leave (asks first). Most Bluetooth page-turner pedals send these keys.
- Next/Prev only move; they stop any playback but don't start the next song. Play is always a separate tap (or Space), unless auto-advance moved on for you.
- The system Back gesture/button doesn't leave performance mode; a short notice points to "Hold to exit".

### 5.8 Backup and data safety
- **Export:** creates the JSON backup. On mobile, use the Web Share API (share sheet: Files, AirDrop, Drive, email). Fall back to a file download.
- **Import:** from a file, with Replace or Merge.
- **Persistent storage:** call `navigator.storage.persist()` on first save.
- **Backup reminder:** a gentle banner when there are changes since the last backup and the last backup is older than ~14 days (or there has never been one).
- **iOS install prompt:** in iOS Safari when the app isn't installed, explain "Share → Add to Home Screen". Installed apps are exempt from Safari's 7-day storage eviction.

### 5.9 Settings
- Note duration, gap between notes, voice, speech rate, auto-advance.
- Backup: export, import, last backup date.

## 6. Screens

1. **Library**: search, song list, add song, open set lists, settings.
2. **Song editor**: title, sayAs, note text field, keyboard, chips, preview, save.
3. **Set lists**: list of set lists, create, rename, delete.
4. **Set list editor**: add songs from the library, reorder, start performance.
5. **Performance mode**: focus view (§5.7).
6. **Settings**: §5.9.

## 7. Known risks (check early, in M1)

| Risk | Mitigation |
|---|---|
| iOS silent switch mutes Web Audio | Set `navigator.audioSession.type = "playback"` where supported (Safari 17+). Otherwise show the mute warning. Test on a real iPhone. |
| Audio and speech need a user gesture on iOS | Create and resume the `AudioContext` on the first tap. Check that speech queued *after* the tones still plays on iOS. If it doesn't, "prime" `speechSynthesis` with an empty utterance on the first tap. |
| Timing between tones and speech | Schedule tones on the AudioContext clock. Start speech when the last note ends (timer based on scheduled end time), and handle `onend`/`onerror`. |
| Voice quality and availability vary | Let the user pick a voice. `getVoices()` loads asynchronously, so listen for `voiceschanged`. |
| Browser storage eviction | Persistent storage, iOS install prompt, backup reminders (§5.8). |
| Low notes inaudible on phone speakers | A tone rich in harmonics (§5.2). Test Bb2 and lower on a phone. |

## 8. Milestones

Each milestone ends with something usable that you test on a real phone.

### M1 — "It plays"
- Vite + React + TS scaffold, deploy to static hosting, PWA installable and offline.
- Dexie storage for songs.
- Library: list, search, add, edit, delete.
- Song editor with **text** note entry and parsing.
- Playback: pitch-pipe tones in sequence, then the title spoken. Tap again to stop.
- Export and import backup (JSON).
- **Acceptance:** on an iPhone, an Android phone, and a desktop browser, install the app, add a song offline, tap it, and hear the notes then the title. Bb2 is audible on the phone speaker. Backup round-trips.

### M2 — "Rehearsal-ready"
- Synced piano keyboard and draggable, labelable note chips. Preview.
- `sayAs` field and voice test.
- Settings: voice, rate, note duration and gap.
- Persistent storage request, iOS install prompt, backup reminder.
- **Acceptance:** you can enter a four-part song using only the keyboard. A mispronounced title is fixed with sayAs.

### M3 — "Concert-ready"
- Set lists (create, reorder, delete-cascade).
- Performance mode with all of §5.7: wake lock, dark theme, auto-advance, touch guards, mute warning, keyboard and pedal shortcuts.
- Share sheet for export.
- **Acceptance:** run a full mock concert from a set list using only Next and play (or a Bluetooth pedal). The screen never sleeps.

## 9. Later (not scheduled)

- **Group sharing:** one person edits, others view. Share a set list or library file (same export format), or a share link. No backend needed to start.
- Extra tones (sine, piano, organ) using the tone registry.
- Recorded voice per song.
- Tags or categories for large libraries.
- Optional closing chord after the notes.
- Capacitor or Tauri native wrappers.
- Song metadata (arranger, voicing, notes).

## 10. Open questions

- App name.
- Hosting provider (decide at the M1 deploy).
- Exact default note duration and gap (tune by ear in M1).
