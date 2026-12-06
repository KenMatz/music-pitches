// Set-list helpers (DESIGN.md §5.6, §5.7). Pure functions.

import type { SetList, Song } from "./types";

/** The set list's songs in order, skipping ids that no longer exist. */
export function resolveSongs(list: Pick<SetList, "songIds">, songs: Song[]): Song[] {
  const byId = new Map(songs.map((s) => [s.id, s]));
  return list.songIds.flatMap((id) => {
    const s = byId.get(id);
    return s ? [s] : [];
  });
}

/** Add the song at the end, or remove it if it's already in the list. */
export function toggleSongId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= items.length || to < 0 || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

export type PerformAction = "toggle" | "next" | "prev" | "exit";

/**
 * Keyboard and Bluetooth page-turner shortcuts (DESIGN.md §5.7). Most
 * pedals send PageDown/PageUp or the arrow keys.
 */
export function keyToAction(key: string): PerformAction | null {
  switch (key) {
    case " ":
    case "Enter":
      return "toggle";
    case "ArrowRight":
    case "ArrowDown":
    case "PageDown":
      return "next";
    case "ArrowLeft":
    case "ArrowUp":
    case "PageUp":
      return "prev";
    case "Escape":
      return "exit";
    default:
      return null;
  }
}

export function clampIndex(i: number, length: number): number {
  return Math.max(0, Math.min(i, length - 1));
}
