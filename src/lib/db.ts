// IndexedDB storage via Dexie (DESIGN.md §3, §4).

import Dexie, { type EntityTable } from "dexie";
import { DEFAULT_SETTINGS, type AppSettings, type SetList, type Song } from "./types";

/** The settings table holds one row with this key. */
interface SettingsRow extends Partial<AppSettings> {
  key: "app";
}

export class PitchesDB extends Dexie {
  songs!: EntityTable<Song, "id">;
  /** Created now so the schema is stable; used from M3. */
  setLists!: EntityTable<SetList, "id">;
  settings!: EntityTable<SettingsRow, "key">;

  constructor(name = "music-pitches") {
    super(name);
    this.version(1).stores({
      songs: "id, title, updatedAt",
      setLists: "id, name, updatedAt",
    });
    // v2 (M2): settings table. Existing songs and set lists are untouched.
    this.version(2).stores({
      settings: "key",
    });
  }
}

export const db = new PitchesDB();

export function newId(): string {
  return crypto.randomUUID();
}

// ---- Settings ----

/** Stored values over defaults, so new settings get sensible values. */
export function withDefaults(row: Partial<AppSettings> | undefined): AppSettings {
  const { key: _key, ...stored } = (row ?? {}) as Partial<SettingsRow>;
  return { ...DEFAULT_SETTINGS, ...stored };
}

export async function getSettings(database: PitchesDB = db): Promise<AppSettings> {
  return withDefaults(await database.settings.get("app"));
}

export async function updateSettings(patch: Partial<AppSettings>, database: PitchesDB = db): Promise<void> {
  await database.transaction("rw", database.settings, async () => {
    const current = (await database.settings.get("app")) ?? { key: "app" as const };
    await database.settings.put({ ...current, ...patch, key: "app" });
  });
}

/** Record that library data changed (drives the backup reminder). */
export async function markChanged(database: PitchesDB = db, now = Date.now()): Promise<void> {
  await updateSettings({ lastChangeAt: now }, database);
}

// ---- Songs ----

export async function saveSong(song: Song, database: PitchesDB = db): Promise<void> {
  await database.songs.put(song);
  await markChanged(database);
}

/** Delete a song and remove it from every set list (DESIGN.md §5.6). */
export async function deleteSong(id: string, database: PitchesDB = db, now = Date.now()): Promise<void> {
  await database.transaction("rw", database.songs, database.setLists, async () => {
    await database.songs.delete(id);
    const lists = await database.setLists.filter((l) => l.songIds.includes(id)).toArray();
    for (const l of lists) {
      await database.setLists.put({ ...l, songIds: l.songIds.filter((s) => s !== id), updatedAt: now });
    }
  });
  await markChanged(database);
}

/** Set lists that include a song, for the delete confirmation. */
export async function setListsContaining(songId: string, database: PitchesDB = db): Promise<SetList[]> {
  return database.setLists.filter((l) => l.songIds.includes(songId)).toArray();
}

// ---- Set lists ----

export async function createSetList(name: string, database: PitchesDB = db, now = Date.now()): Promise<string> {
  const id = newId();
  await database.setLists.put({ id, name: name.trim() || "Untitled set list", songIds: [], createdAt: now, updatedAt: now });
  await markChanged(database);
  return id;
}

export async function updateSetList(
  id: string,
  patch: Partial<Pick<SetList, "name" | "songIds">>,
  database: PitchesDB = db,
  now = Date.now(),
): Promise<void> {
  await database.setLists.update(id, { ...patch, updatedAt: now });
  await markChanged(database);
}

export async function deleteSetList(id: string, database: PitchesDB = db): Promise<void> {
  await database.setLists.delete(id);
  await markChanged(database);
}

export function sortByName(lists: SetList[]): SetList[] {
  return [...lists].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

export function sortByTitle(songs: Song[]): Song[] {
  return [...songs].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
}
