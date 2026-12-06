import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { createSetList, deleteSetList, deleteSong, PitchesDB, setListsContaining, sortByName, updateSetList } from "./db";
import { clampIndex, keyToAction, moveItem, resolveSongs, toggleSongId } from "./setlist";
import type { Song } from "./types";

const song = (id: string, title = id): Song => ({ id, title, notes: [{ pitch: "C4" }], createdAt: 1, updatedAt: 1 });

describe("set list helpers", () => {
  it("resolveSongs keeps order and skips missing songs", () => {
    const songs = [song("a"), song("b"), song("c")];
    expect(resolveSongs({ songIds: ["c", "x", "a"] }, songs).map((s) => s.id)).toEqual(["c", "a"]);
  });

  it("toggleSongId adds at the end or removes", () => {
    expect(toggleSongId(["a", "b"], "c")).toEqual(["a", "b", "c"]);
    expect(toggleSongId(["a", "b", "c"], "b")).toEqual(["a", "c"]);
  });

  it("moveItem moves and ignores out-of-range moves", () => {
    expect(moveItem(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(moveItem(["a", "b"], 0, 1)).toEqual(["b", "a"]);
    const same = ["a"];
    expect(moveItem(same, 0, -1)).toBe(same);
  });

  it("clampIndex", () => {
    expect(clampIndex(-1, 3)).toBe(0);
    expect(clampIndex(5, 3)).toBe(2);
    expect(clampIndex(1, 3)).toBe(1);
  });
});

describe("performance shortcuts", () => {
  it.each([
    [" ", "toggle"],
    ["Enter", "toggle"],
    ["ArrowRight", "next"],
    ["ArrowDown", "next"],
    ["PageDown", "next"],
    ["ArrowLeft", "prev"],
    ["ArrowUp", "prev"],
    ["PageUp", "prev"],
    ["Escape", "exit"],
    ["a", null],
    ["Tab", null],
  ])("%j -> %s", (key, action) => {
    expect(keyToAction(key)).toBe(action);
  });
});

describe("set list storage", () => {
  const dbs: PitchesDB[] = [];
  let n = 0;
  const fresh = () => {
    const d = new PitchesDB(`m3-${n++}`);
    dbs.push(d);
    return d;
  };
  afterEach(async () => {
    for (const d of dbs.splice(0)) await d.delete();
  });

  it("create, rename, set songs, delete", async () => {
    const d = fresh();
    const id = await createSetList("  Spring  ", d, 10);
    expect(await d.setLists.get(id)).toEqual({ id, name: "Spring", songIds: [], createdAt: 10, updatedAt: 10 });
    await updateSetList(id, { name: "Spring Concert", songIds: ["a", "b"] }, d, 20);
    expect(await d.setLists.get(id)).toMatchObject({ name: "Spring Concert", songIds: ["a", "b"], updatedAt: 20 });
    await deleteSetList(id, d);
    expect(await d.setLists.count()).toBe(0);
  });

  it("blank name becomes Untitled", async () => {
    const d = fresh();
    const id = await createSetList("  ", d);
    expect((await d.setLists.get(id))?.name).toBe("Untitled set list");
  });

  it("deleting a song removes it from every set list", async () => {
    const d = fresh();
    await d.songs.bulkPut([song("a"), song("b")]);
    const one = await createSetList("One", d);
    const two = await createSetList("Two", d);
    const three = await createSetList("Three", d);
    await updateSetList(one, { songIds: ["a", "b"] }, d);
    await updateSetList(two, { songIds: ["b", "a"] }, d);
    await updateSetList(three, { songIds: ["b"] }, d);

    expect(sortByName(await setListsContaining("a", d)).map((l) => l.name)).toEqual(["One", "Two"]);
    await deleteSong("a", d, 99);
    expect(await d.songs.get("a")).toBeUndefined();
    expect((await d.setLists.get(one))?.songIds).toEqual(["b"]);
    expect((await d.setLists.get(two))).toMatchObject({ songIds: ["b"], updatedAt: 99 });
    expect((await d.setLists.get(three))?.songIds).toEqual(["b"]);
  });
});
