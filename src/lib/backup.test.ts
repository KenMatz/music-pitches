import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { applyImport, buildBackup, exportAll, mergeById, validateBackup } from "./backup";
import { PitchesDB } from "./db";
import type { Song } from "./types";

const song = (id: string, title: string, updatedAt = 1, pitches = ["C4"]): Song => ({
  id,
  title,
  notes: pitches.map((pitch) => ({ pitch })),
  createdAt: 1,
  updatedAt,
});

describe("validateBackup", () => {
  it("accepts a round-tripped backup", () => {
    const file = buildBackup({ songs: [song("a", "Shenandoah", 1, ["Bb2", "F3"])], setLists: [] });
    const r = validateBackup(JSON.parse(JSON.stringify(file)));
    expect(r).toEqual({ ok: true, data: { songs: file.songs, setLists: [] } });
  });

  it("normalizes note spellings and keeps labels and sayAs", () => {
    const file = buildBackup({ songs: [], setLists: [] });
    const raw = {
      ...file,
      songs: [{ ...song("a", "Ubi Caritas"), sayAs: "OO-bee", notes: [{ pitch: "b♭2", label: "Bass" }] }],
    };
    const r = validateBackup(raw);
    expect(r.ok && r.data.songs[0]).toMatchObject({ sayAs: "OO-bee", notes: [{ pitch: "Bb2", label: "Bass" }] });
  });

  it.each([
    ["not an object", 42],
    ["wrong app", { app: "other", formatVersion: 1, songs: [] }],
    ["newer format", { app: "music-pitches", formatVersion: 99, songs: [] }],
    ["no songs array", { app: "music-pitches", formatVersion: 1 }],
    ["song without notes", { app: "music-pitches", formatVersion: 1, songs: [{ ...song("a", "X"), notes: [] }] }],
    ["bad pitch", { app: "music-pitches", formatVersion: 1, songs: [song("a", "X", 1, ["Q4"])] }],
    ["blank title", { app: "music-pitches", formatVersion: 1, songs: [song("a", "  ")] }],
  ])("rejects %s", (_, raw) => {
    expect(validateBackup(raw).ok).toBe(false);
  });
});

describe("mergeById", () => {
  it("adds new items and keeps the newer version on conflict", () => {
    const existing = [song("a", "Old A", 5), song("b", "B", 5)];
    const incoming = [song("a", "New A", 9), song("b", "Stale B", 1), song("c", "C", 1)];
    const merged = mergeById(existing, incoming);
    expect(merged.map((s) => s.title).sort()).toEqual(["B", "C", "New A"]);
  });
});

describe("applyImport", () => {
  let n = 0;
  const dbs: PitchesDB[] = [];
  const freshDb = () => {
    const d = new PitchesDB(`test-${n++}`);
    dbs.push(d);
    return d;
  };
  afterEach(async () => {
    for (const d of dbs.splice(0)) await d.delete();
  });

  it("replace removes songs not in the backup", async () => {
    const d = freshDb();
    await d.songs.bulkPut([song("a", "A"), song("b", "B")]);
    await applyImport(d, { songs: [song("c", "C")], setLists: [] }, "replace");
    expect((await d.songs.toArray()).map((s) => s.id)).toEqual(["c"]);
  });

  it("merge keeps existing songs and adds new ones", async () => {
    const d = freshDb();
    await d.songs.bulkPut([song("a", "A", 5)]);
    await applyImport(d, { songs: [song("a", "Older A", 1), song("b", "B")], setLists: [] }, "merge");
    const all = await d.songs.toArray();
    expect(all.map((s) => s.title).sort()).toEqual(["A", "B"]);
  });

  it("export then import round-trips", async () => {
    const src = freshDb();
    await src.songs.bulkPut([song("a", "A", 1, ["Bb2", "D4"])]);
    const file = JSON.parse(JSON.stringify(await exportAll(src)));
    const v = validateBackup(file);
    expect(v.ok).toBe(true);
    const dst = freshDb();
    if (v.ok) await applyImport(dst, v.data, "replace");
    expect(await dst.songs.toArray()).toEqual(await src.songs.toArray());
  });
});
