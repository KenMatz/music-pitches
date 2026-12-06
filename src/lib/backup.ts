// Backup export/import (DESIGN.md §4 "Export / backup file format", §5.8).

import { markChanged, type PitchesDB } from "./db";
import { parseNote } from "./notes";
import type { Note, SetList, Song } from "./types";

export const APP_ID = "music-pitches";
export const FORMAT_VERSION = 1;

export interface BackupFile {
  app: typeof APP_ID;
  formatVersion: number;
  exportedAt: string;
  songs: Song[];
  setLists: SetList[];
}

export interface BackupData {
  songs: Song[];
  setLists: SetList[];
}

export type ImportMode = "replace" | "merge";

export function buildBackup(data: BackupData, now = new Date()): BackupFile {
  return {
    app: APP_ID,
    formatVersion: FORMAT_VERSION,
    exportedAt: now.toISOString(),
    songs: data.songs,
    setLists: data.setLists,
  };
}

export function backupFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `music-pitches-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

type Validation = { ok: true; data: BackupData } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function validateSong(v: unknown, i: number): Song | string {
  const where = `song ${i + 1}`;
  if (!isObj(v)) return `${where} isn't an object`;
  if (!isStr(v.id) || !v.id) return `${where} has no id`;
  if (!isStr(v.title) || !v.title.trim()) return `${where} has no title`;
  if (v.sayAs !== undefined && !isStr(v.sayAs)) return `${where} has an invalid "say as"`;
  if (!isNum(v.createdAt) || !isNum(v.updatedAt)) return `${where} has invalid dates`;
  if (!Array.isArray(v.notes) || v.notes.length === 0) return `${where} ("${v.title}") has no notes`;
  const notes: Note[] = [];
  for (const n of v.notes) {
    if (!isObj(n) || !isStr(n.pitch)) return `${where} ("${v.title}") has an invalid note`;
    const p = parseNote(n.pitch);
    if (!p.ok) return `${where} ("${v.title}"): ${p.error}`;
    if (n.label !== undefined && !isStr(n.label)) return `${where} ("${v.title}") has an invalid label`;
    notes.push(n.label ? { pitch: p.note.pitch, label: n.label } : { pitch: p.note.pitch });
  }
  const song: Song = { id: v.id, title: v.title, notes, createdAt: v.createdAt, updatedAt: v.updatedAt };
  if (isStr(v.sayAs) && v.sayAs) song.sayAs = v.sayAs;
  return song;
}

function validateSetList(v: unknown, i: number): SetList | string {
  const where = `set list ${i + 1}`;
  if (!isObj(v)) return `${where} isn't an object`;
  if (!isStr(v.id) || !v.id) return `${where} has no id`;
  if (!isStr(v.name)) return `${where} has no name`;
  if (!Array.isArray(v.songIds) || !v.songIds.every(isStr)) return `${where} has invalid songs`;
  if (!isNum(v.createdAt) || !isNum(v.updatedAt)) return `${where} has invalid dates`;
  return { id: v.id, name: v.name, songIds: [...v.songIds], createdAt: v.createdAt, updatedAt: v.updatedAt };
}

/** Check a parsed JSON value is a usable backup. Normalizes note spellings. */
export function validateBackup(json: unknown): Validation {
  if (!isObj(json) || json.app !== APP_ID) return { ok: false, error: "This isn't a Music Pitches backup file." };
  if (!isNum(json.formatVersion) || json.formatVersion > FORMAT_VERSION) {
    return { ok: false, error: "This backup was made by a newer version of the app. Update the app and try again." };
  }
  if (!Array.isArray(json.songs)) return { ok: false, error: "The backup has no song list." };
  const songs: Song[] = [];
  for (const [i, s] of json.songs.entries()) {
    const r = validateSong(s, i);
    if (typeof r === "string") return { ok: false, error: `Problem in backup: ${r}.` };
    songs.push(r);
  }
  const setLists: SetList[] = [];
  const rawLists = json.setLists ?? [];
  if (!Array.isArray(rawLists)) return { ok: false, error: "The backup's set lists are invalid." };
  for (const [i, l] of rawLists.entries()) {
    const r = validateSetList(l, i);
    if (typeof r === "string") return { ok: false, error: `Problem in backup: ${r}.` };
    setLists.push(r);
  }
  return { ok: true, data: { songs, setLists } };
}

/** Merge by id; on conflict the newer `updatedAt` wins (DESIGN.md §4). */
export function mergeById<T extends { id: string; updatedAt: number }>(existing: T[], incoming: T[]): T[] {
  const byId = new Map(existing.map((x) => [x.id, x]));
  for (const x of incoming) {
    const cur = byId.get(x.id);
    if (!cur || x.updatedAt > cur.updatedAt) byId.set(x.id, x);
  }
  return [...byId.values()];
}

export async function exportAll(database: PitchesDB): Promise<BackupFile> {
  const [songs, setLists] = await Promise.all([database.songs.toArray(), database.setLists.toArray()]);
  return buildBackup({ songs, setLists });
}

export async function applyImport(database: PitchesDB, data: BackupData, mode: ImportMode): Promise<void> {
  await database.transaction("rw", database.songs, database.setLists, async () => {
    if (mode === "replace") {
      await database.songs.clear();
      await database.setLists.clear();
      await database.songs.bulkPut(data.songs);
      await database.setLists.bulkPut(data.setLists);
    } else {
      const [songs, setLists] = await Promise.all([database.songs.toArray(), database.setLists.toArray()]);
      await database.songs.bulkPut(mergeById(songs, data.songs));
      await database.setLists.bulkPut(mergeById(setLists, data.setLists));
    }
  });
  await markChanged(database);
}
