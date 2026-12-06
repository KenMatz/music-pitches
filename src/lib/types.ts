// Data model — see DESIGN.md §4.

/** Pitches use scientific pitch notation: middle C = C4. */
export interface Note {
  /** Canonical form, e.g. "Bb2", "F#4", "C4". */
  pitch: string;
  /** Optional part label, e.g. "Tenor". */
  label?: string;
}

export interface Song {
  id: string;
  title: string;
  /** Optional pronunciation override for speech. */
  sayAs?: string;
  /** Ordered; play order = array order; length >= 1. */
  notes: Note[];
  createdAt: number;
  updatedAt: number;
}

export interface SetList {
  id: string;
  name: string;
  /** Ordered song ids; a song may appear in many set lists. */
  songIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface PlaybackSettings {
  toneId: string;
  noteDurationMs: number;
  noteGapMs: number;
  voiceURI?: string;
  speechRate: number;
}

export const DEFAULT_PLAYBACK: PlaybackSettings = {
  toneId: "pitchpipe",
  noteDurationMs: 1200,
  noteGapMs: 250,
  speechRate: 1.0,
};

/** Everything stored in the settings table (DESIGN.md §4 Settings). */
export interface AppSettings extends PlaybackSettings {
  /** Performance mode (M3). */
  autoAdvance: boolean;
  /** Spell black keys on the editor keyboard as flats or sharps. */
  blackKeySpelling: "flat" | "sharp";
  lastBackupAt?: number;
  lastChangeAt?: number;
  /** "Later" on the backup reminder hides it until this time. */
  backupReminderSnoozedUntil?: number;
  installHintDismissed?: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  ...DEFAULT_PLAYBACK,
  autoAdvance: false,
  blackKeySpelling: "flat",
};
