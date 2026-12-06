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

export async function deleteSong(id: string, database: PitchesDB = db): Promise<void> {
  await database.songs.delete(id);
  await markChanged(database);
}

export function sortByTitle(songs: Song[]): Song[] {
  return [...songs].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
}
