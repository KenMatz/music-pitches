// Note-list editing shared by the text field, keyboard, and chips
// (DESIGN.md §5.4). All functions return new arrays.

import { parseNoteList } from "./notes";
import type { Note } from "./types";

export interface TextApplyResult {
  notes: Note[];
  errors: string[];
  /** Pitches whose octave was assumed (e.g. "Bb" -> "Bb4"). */
  assumed: string[];
}

/**
 * Parse typed text into notes. Labels carry over by position, so typing
 * over a pitch keeps that slot's part label.
 */
export function applyText(text: string, previous: Note[]): TextApplyResult {
  const parsed = parseNoteList(text);
  const notes = parsed.notes.map((p, i) => {
    const label = previous[i]?.label;
    return label ? { pitch: p.pitch, label } : { pitch: p.pitch };
  });
  return {
    notes,
    errors: parsed.errors,
    assumed: parsed.notes.filter((n) => n.octaveAssumed).map((n) => n.pitch),
  };
}

export function appendNote(notes: Note[], pitch: string): Note[] {
  return [...notes, { pitch }];
}

export function removeNoteAt(notes: Note[], index: number): Note[] {
  return notes.filter((_, i) => i !== index);
}

export function moveNote(notes: Note[], from: number, to: number): Note[] {
  if (from === to || from < 0 || from >= notes.length || to < 0 || to >= notes.length) return notes;
  const next = [...notes];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/** Set a label as typed (trim with `cleanLabels` when saving). Blank removes it. */
export function setNoteLabel(notes: Note[], index: number, label: string): Note[] {
  return notes.map((n, i) => {
    if (i !== index) return n;
    return label.trim() ? { pitch: n.pitch, label } : { pitch: n.pitch };
  });
}

/** Trim labels and drop blank ones, for saving. */
export function cleanLabels(notes: Note[]): Note[] {
  return notes.map((n) => {
    const label = n.label?.trim();
    return label ? { pitch: n.pitch, label } : { pitch: n.pitch };
  });
}
