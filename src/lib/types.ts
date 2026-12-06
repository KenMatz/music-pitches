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

/** M1 uses fixed defaults; M2 makes these editable in Settings. */
export const DEFAULT_PLAYBACK: PlaybackSettings = {
  toneId: "pitchpipe",
  noteDurationMs: 1200,
  noteGapMs: 250,
  speechRate: 1.0,
};
