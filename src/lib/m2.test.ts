import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import { applyImport } from "./backup";
import { getSettings, PitchesDB, saveSong, updateSettings, withDefaults } from "./db";
import { isBlackKey, keyboardKeys, midiToPitch } from "./keyboard";
import { appendNote, applyText, cleanLabels, moveNote, removeNoteAt, setNoteLabel } from "./noteEdit";
import { parseNote } from "./notes";
import { BACKUP_REMINDER_AGE_MS, DAY_MS, shouldRemindBackup, shouldShowInstallHint } from "./safety";
import { DEFAULT_SETTINGS } from "./types";

describe("keyboard", () => {
  it("spells keys as flats or sharps", () => {
    expect(midiToPitch(60)).toBe("C4");
    expect(midiToPitch(58)).toBe("Bb3");
    expect(midiToPitch(58, "sharp")).toBe("A#3");
    expect(midiToPitch(21)).toBe("A0");
    expect(midiToPitch(108)).toBe("C8");
  });

  it("every key's name parses back to the same MIDI number", () => {
    for (const k of keyboardKeys()) {
      for (const sp of ["flat", "sharp"] as const) {
        const r = parseNote(midiToPitch(k.midi, sp));
        expect(r.ok && r.note.midi).toBe(k.midi);
      }
    }
  });

  it("has 88 keys, 52 white, A0 to C8", () => {
    const keys = keyboardKeys();
    expect(keys).toHaveLength(88);
    expect(keys.filter((k) => !k.black)).toHaveLength(52);
    expect(keys[0]).toEqual({ midi: 21, black: false, whiteIndex: 0 });
    expect(keys[1]).toEqual({ midi: 22, black: true, whiteIndex: 0 });
    expect(isBlackKey(61)).toBe(true);
    expect(isBlackKey(64)).toBe(false);
  });
});

describe("note editing", () => {
  const notes = [{ pitch: "Bb2", label: "Bass" }, { pitch: "F3" }, { pitch: "D4", label: "Lead" }];

  it("text edits keep labels by position and report assumed octaves", () => {
    const r = applyText("C3 F3 bb", notes);
    expect(r.notes).toEqual([{ pitch: "C3", label: "Bass" }, { pitch: "F3" }, { pitch: "Bb4", label: "Lead" }]);
    expect(r.assumed).toEqual(["Bb4"]);
    expect(r.errors).toEqual([]);
  });

  it("append, remove, move, label", () => {
    expect(appendNote(notes, "Bb4").map((n) => n.pitch)).toEqual(["Bb2", "F3", "D4", "Bb4"]);
    expect(removeNoteAt(notes, 1).map((n) => n.pitch)).toEqual(["Bb2", "D4"]);
    expect(moveNote(notes, 0, 2).map((n) => n.pitch)).toEqual(["F3", "D4", "Bb2"]);
    expect(moveNote(notes, 0, 2)[2]).toEqual({ pitch: "Bb2", label: "Bass" });
    expect(moveNote(notes, 0, 9)).toBe(notes);
    expect(setNoteLabel(notes, 1, "Tenor ")[1]).toEqual({ pitch: "F3", label: "Tenor " }); // mid-typing
    expect(cleanLabels(setNoteLabel(notes, 1, " Tenor 1 "))[1]).toEqual({ pitch: "F3", label: "Tenor 1" });
    expect(setNoteLabel(notes, 0, " ")[0]).toEqual({ pitch: "Bb2" });
  });
});

describe("backup reminder", () => {
  const now = 1_000 * DAY_MS;
  it("stays quiet with no songs or no changes", () => {
    expect(shouldRemindBackup({ lastChangeAt: now }, 0, now)).toBe(false);
    expect(shouldRemindBackup({}, 3, now)).toBe(false);
  });
  it("reminds when never backed up", () => {
    expect(shouldRemindBackup({ lastChangeAt: now }, 1, now)).toBe(true);
  });
  it("reminds only when the backup is old and there are newer changes", () => {
    const old = now - BACKUP_REMINDER_AGE_MS - 1;
    expect(shouldRemindBackup({ lastBackupAt: old, lastChangeAt: now }, 1, now)).toBe(true);
    expect(shouldRemindBackup({ lastBackupAt: old, lastChangeAt: old - 1 }, 1, now)).toBe(false);
    expect(shouldRemindBackup({ lastBackupAt: now - DAY_MS, lastChangeAt: now }, 1, now)).toBe(false);
  });
  it("respects snooze", () => {
    expect(shouldRemindBackup({ lastChangeAt: now, backupReminderSnoozedUntil: now + 1 }, 1, now)).toBe(false);
    expect(shouldRemindBackup({ lastChangeAt: now, backupReminderSnoozedUntil: now - 1 }, 1, now)).toBe(true);
  });
});

describe("install hint", () => {
  const iphoneSafari =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const iphoneChrome = iphoneSafari.replace("Version/18.0", "CriOS/130.0");
  const ipadDesktopUA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
  const android = "Mozilla/5.0 (Linux; Android 15; SM-S931U) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36";

  it.each([
    ["iPhone Safari", iphoneSafari, 5, false, undefined, true],
    ["installed iPhone app", iphoneSafari, 5, true, undefined, false],
    ["dismissed", iphoneSafari, 5, false, true, false],
    ["Chrome on iPhone", iphoneChrome, 5, false, undefined, false],
    ["iPad (desktop UA + touch)", ipadDesktopUA, 5, false, undefined, true],
    ["Mac Safari", ipadDesktopUA, 0, false, undefined, false],
    ["Android", android, 5, false, undefined, false],
  ])("%s", (_, userAgent, maxTouchPoints, standalone, dismissed, expected) => {
    expect(shouldShowInstallHint({ userAgent, maxTouchPoints, standalone }, dismissed)).toBe(expected);
  });
});

describe("settings storage", () => {
  const dbs: PitchesDB[] = [];
  let n = 0;
  const fresh = () => {
    const d = new PitchesDB(`m2-${n++}`);
    dbs.push(d);
    return d;
  };
  afterEach(async () => {
    for (const d of dbs.splice(0)) await d.delete();
  });

  it("defaults, then stores patches", async () => {
    const d = fresh();
    expect(await getSettings(d)).toEqual(DEFAULT_SETTINGS);
    await updateSettings({ speechRate: 1.3 }, d);
    await updateSettings({ noteGapMs: 100 }, d);
    expect(await getSettings(d)).toEqual({ ...DEFAULT_SETTINGS, speechRate: 1.3, noteGapMs: 100 });
  });

  it("withDefaults fills in settings added later", () => {
    expect(withDefaults({ speechRate: 2 }).blackKeySpelling).toBe("flat");
  });

  it("saving a song and importing record a change", async () => {
    const d = fresh();
    await saveSong({ id: "a", title: "A", notes: [{ pitch: "C4" }], createdAt: 1, updatedAt: 1 }, d);
    const t1 = (await getSettings(d)).lastChangeAt;
    expect(t1).toBeTypeOf("number");
    await updateSettings({ lastChangeAt: 0 }, d);
    await applyImport(d, { songs: [], setLists: [] }, "merge");
    expect((await getSettings(d)).lastChangeAt).toBeGreaterThan(0);
  });

  it("upgrading an M1 (v1) database keeps its songs", async () => {
    const name = `m2-upgrade-${n++}`;
    const v1 = new Dexie(name);
    v1.version(1).stores({ songs: "id, title, updatedAt", setLists: "id, name, updatedAt" });
    await v1.table("songs").put({ id: "s", title: "Old", notes: [{ pitch: "C4" }], createdAt: 1, updatedAt: 1 });
    v1.close();
    const v2 = new PitchesDB(name);
    dbs.push(v2);
    expect((await v2.songs.toArray()).map((s) => s.title)).toEqual(["Old"]);
    expect(await getSettings(v2)).toEqual(DEFAULT_SETTINGS);
  });
});
