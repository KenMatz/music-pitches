// IndexedDB storage via Dexie (DESIGN.md §3, §4).

import Dexie, { type EntityTable } from "dexie";
import type { SetList, Song } from "./types";

export class PitchesDB extends Dexie {
  songs!: EntityTable<Song, "id">;
  /** Created now so the schema is stable; used from M3. */
  setLists!: EntityTable<SetList, "id">;

  constructor(name = "music-pitches") {
    super(name);
    this.version(1).stores({
      songs: "id, title, updatedAt",
      setLists: "id, name, updatedAt",
    });
  }
}

export const db = new PitchesDB();

export function newId(): string {
  return crypto.randomUUID();
}

export async function saveSong(song: Song, database: PitchesDB = db): Promise<void> {
  await database.songs.put(song);
}

export async function deleteSong(id: string, database: PitchesDB = db): Promise<void> {
  await database.songs.delete(id);
}

export function sortByTitle(songs: Song[]): Song[] {
  return [...songs].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
}
