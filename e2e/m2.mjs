// End-to-end check of M2. Usage: node m2.mjs [baseURL]
import { chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BASE = process.argv[2] ?? "http://localhost:4173/";
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`);
const OUT = fileURLToPath(new URL("./out", import.meta.url));
mkdirSync(OUT, { recursive: true });


// Wait up to 3 s for an element to appear / disappear; returns true/false.
const shows = (page, sel) => page.waitForSelector(sel, { timeout: 3000 }).then(() => true, () => false);
const gone = (page, sel) => page.waitForSelector(sel, { state: "hidden", timeout: 3000 }).then(() => true, () => false);

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];

const instrument = () => {
  window.__log = [];
  const t0 = performance.now();
  const log = (e) => window.__log.push([Math.round(performance.now() - t0), e]);
  const origOsc = AudioContext.prototype.createOscillator;
  AudioContext.prototype.createOscillator = function () {
    const o = origOsc.call(this);
    const origStart = o.start.bind(o);
    o.start = (when) => {
      log(`osc ${o.frequency.value.toFixed(1)} ${when.toFixed(3)}`);
      return origStart(when);
    };
    return o;
  };
  const synth = window.speechSynthesis;
  const origSpeak = synth.speak.bind(synth);
  synth.speak = (u) => {
    log(`speak "${u.text}" rate=${u.rate}`);
    if (u.text.trim()) setTimeout(() => u.onend && u.onend(new Event("end")), 300);
    return origSpeak(u);
  };
  if (navigator.storage) {
    const orig = navigator.storage.persist?.bind(navigator.storage);
    navigator.storage.persist = () => {
      log("persist");
      return orig ? orig() : Promise.resolve(false);
    };
  }
};

async function newPage(contextOpts) {
  const context = await browser.newContext({ acceptDownloads: true, ...contextOpts });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(instrument);
  return { context, page };
}

const logOf = (page) => page.evaluate(() => window.__log);
const clearLog = (page) => page.evaluate(() => (window.__log = []));
const notesText = (page) => page.inputValue("#notes-text");
const chipTexts = (page) => page.$$eval(".chip-btn", (els) => els.map((e) => e.textContent));
const setRange = (page, label, value) =>
  page.evaluate(
    ([label, value]) => {
      const field = [...document.querySelectorAll("label.slider")].find((l) => l.textContent.startsWith(label));
      const input = field.querySelector("input");
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, String(value));
      input.dispatchEvent(new Event("input", { bubbles: true }));
    },
    [label, value],
  );

// ---------- Desktop session ----------
{
  const { page } = await newPage({ viewport: { width: 1100, height: 900 } });
  await page.goto(BASE);
  await page.waitForSelector("text=No songs yet.");
  check("no install hint on desktop", await gone(page, "text=Add Pitches to your Home Screen"));
  check("no backup reminder with no songs", await gone(page, "text=Back up your songs"));

  // Acceptance 1: four-part song with only the keyboard.
  await page.click("text=+ Add song");
  await page.fill('input[placeholder="e.g. Shenandoah"]', "Shenandoah");
  await clearLog(page);
  for (const p of ["Bb2", "F3", "D4", "Bb4"]) await page.click(`.key[data-pitch="${p}"]`);
  check("keyboard fills the text field", (await notesText(page)) === "Bb2 F3 D4 Bb4", await notesText(page));
  check("chips match", (await chipTexts(page)).join(",") === "B♭2,F3,D4,B♭4");
  const tapOscs = (await logOf(page)).filter(([, e]) => e.startsWith("osc"));
  check("each key tap plays its note", tapOscs.map(([, e]) => e.split(" ")[1]).join(",") === "116.5,174.6,293.7,466.2");
  const lit = await page.$$eval(".key.on", (els) => els.map((e) => e.dataset.pitch));
  check("entered keys are highlighted", lit.join(",") === "Bb2,F3,D4,Bb4", lit.join(","));

  // Sharp spelling + remove last.
  await page.click(".seg button:has-text('♯')");
  await page.click('.key[data-pitch="A#3"]');
  check("sharp spelling on black keys", (await notesText(page)) === "Bb2 F3 D4 Bb4 A#3");
  await page.click("button[aria-label='Remove last note']");
  check("⌫ removes the last note", (await notesText(page)) === "Bb2 F3 D4 Bb4");
  await page.click(".seg button:has-text('♭')");

  // Chips: select, label, move, delete.
  await page.click(".chip-btn >> nth=0");
  check("tapping a chip opens its panel", await shows(page, "text=Part label for B♭2"));
  await page.fill(".chip-panel input", "Bass");
  await page.click(".chip-btn >> nth=1");
  await page.fill(".chip-panel input", "Tenor 1");
  check("labels show on chips (spaces kept)", (await chipTexts(page)).join(",") === "B♭2Bass,F3Tenor 1,D4,B♭4", (await chipTexts(page)).join(","));
  await page.click("button[aria-label='Move later']");
  check("move later", (await notesText(page)) === "Bb2 D4 F3 Bb4");
  await page.click("button[aria-label='Move earlier']");
  check("move earlier", (await notesText(page)) === "Bb2 F3 D4 Bb4");

  // Drag chip 0 to position 2 with the mouse.
  const b0 = await page.locator(".chip-btn").nth(0).boundingBox();
  const b2 = await page.locator(".chip-btn").nth(2).boundingBox();
  await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2);
  await page.mouse.down();
  await page.mouse.move(b0.x + b0.width / 2 + 10, b0.y + b0.height / 2, { steps: 3 });
  await page.mouse.move(b2.x + b2.width / 2 + 5, b2.y + b2.height / 2, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  check("drag to reorder", (await notesText(page)) === "F3 D4 Bb2 Bb4", await notesText(page));
  const labelsAfterDrag = (await chipTexts(page)).join(",");
  check("labels move with dragged notes", labelsAfterDrag === "F3Tenor 1,D4,B♭2Bass,B♭4", labelsAfterDrag);
  // Put back in order by typing.
  await page.fill("#notes-text", "Bb2 F3 D4 Bb4");
  // Labels follow position on text edits.
  const afterType = (await chipTexts(page)).join(",");
  check("typed text syncs to chips and keyboard", afterType.startsWith("B♭2Tenor 1,F3,D4Bass") && (await page.$$(".key.on")).length === 4, afterType);
  // Fix labels to sensible parts
  await page.click(".chip-btn >> nth=0");
  await page.fill(".chip-panel input", "Bass");
  await page.click(".chip-btn >> nth=2");
  await page.fill(".chip-panel input", "Lead");
  await page.click(".chip-btn >> nth=1");
  await page.fill(".chip-panel input", "");
  await page.click(".chip-panel button:has-text('Delete')");
  check("delete chip", (await notesText(page)) === "Bb2 D4 Bb4", await notesText(page));
  await page.click('.key[data-pitch="F3"]');
  await page.fill("#notes-text", "Bb2 F3 D4 Bb4");

  // Acceptance 2: say it like.
  await page.fill("#say-as", "Shen-an-DOE-ah");
  await clearLog(page);
  await page.click("button[aria-label='Test how the title is spoken']");
  await page.waitForTimeout(100);
  check("voice test speaks the say-as text", (await logOf(page)).some(([, e]) => e.startsWith('speak "Shen-an-DOE-ah"')));
  await page.screenshot({ path: `${OUT}/m2-editor.png`, fullPage: true });
  await clearLog(page);
  await page.click("text=Save");
  await page.waitForSelector(".song-title:text('Shenandoah')");
  check("persistent storage requested on save", (await logOf(page)).some(([, e]) => e === "persist"));

  // Backup reminder after first change.
  check("backup reminder appears after a change", await shows(page, "text=Back up your songs"));
  await page.click("text=Later");
  check("Later hides the reminder", await gone(page, "text=Back up your songs"));
  await page.reload();
  await page.waitForSelector(".song-title:text('Shenandoah')");
  check("snooze survives reload", await gone(page, "text=Back up your songs"));

  // Labels + sayAs persisted, spoken on playback.
  await page.click("button[aria-label='Edit Shenandoah']");
  await page.waitForSelector(".chip-btn");
  const chipsReloaded = (await chipTexts(page)).join(",");
  check("labels and say-as saved", chipsReloaded === "B♭2Bass,F3Lead,D4,B♭4" && (await page.inputValue("#say-as")) === "Shen-an-DOE-ah", chipsReloaded + " / sayAs=" + (await page.inputValue("#say-as")));
  await page.click("text=Cancel");

  // Settings: timing, rate, voice list.
  await page.click("button[aria-label='Settings']");
  check("settings shows last backup state", await shows(page, "text=No backup made yet on this device."));
  check("voice picker has device default", (await page.$$eval("select option", (o) => o.map((x) => x.textContent)))[0] === "Device default");
  await setRange(page, "Note length", 0.5);
  await setRange(page, "Gap between notes", 0.1);
  await setRange(page, "Speaking speed", 1.3);
  check("slider values display", await shows(page, "text=0.5 s") && await shows(page, "text=1.3×"));
  await page.click("text=Done");
  await clearLog(page);
  await page.click("button[aria-label='Play Shenandoah']");
  await page.waitForFunction(() => window.__log.some(([, e]) => e.startsWith("speak \"Shen-an")), null, { timeout: 8000 });
  const log = await logOf(page);
  const starts = log.filter(([, e]) => e.startsWith("osc")).map(([, e]) => Number(e.split(" ")[2]));
  const spacing = starts.slice(1).map((t, i) => (t - starts[i]).toFixed(2));
  check("note timing follows settings (0.5 + 0.1 s)", spacing.every((x) => x === "0.60"), spacing.join(","));
  check("library playback speaks say-as at chosen rate", log.some(([, e]) => /^speak "Shen-an-DOE-ah" rate=1\.(3|29999)/.test(e)), log.filter(([, e]) => e.startsWith("speak")).map(([, e]) => e).join("; "));
  await page.waitForSelector(".song.playing", { state: "detached" });

  // Back up now from the reminder (simulate the snooze ending).
  await page.evaluate(async () => {
    const req = indexedDB.open("music-pitches");
    await new Promise((r) => (req.onsuccess = r));
    const db = req.result;
    const tx = db.transaction("settings", "readwrite");
    const store = tx.objectStore("settings");
    const get = store.get("app");
    await new Promise((r) => (get.onsuccess = r));
    store.put({ ...get.result, backupReminderSnoozedUntil: 0 });
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await page.reload();
  await page.waitForSelector("text=Back up your songs");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("text=Back up now")]);
  await page.waitForSelector("text=Back up your songs", { state: "detached" });
  check("Back up now downloads and clears the reminder", dl.suggestedFilename().startsWith("music-pitches-backup-"));
  await page.click("button[aria-label='Settings']");
  check("settings shows last backup time", await shows(page, "text=Last backup:"));
  await page.screenshot({ path: `${OUT}/m2-settings.png`, fullPage: true });
  await page.click("text=Reset to defaults");
  check("reset to defaults", await shows(page, "text=1.2 s") && await shows(page, "text=1.0×"));
  await page.context().close();
}

// ---------- iPhone Safari: install hint ----------
{
  const { page } = await newPage({ ...devices["iPhone 13"] });
  await page.goto(BASE);
  await page.waitForSelector("text=No songs yet.");
  check("install hint in iPhone Safari", await shows(page, "text=Add Pitches to your Home Screen"));
  await page.screenshot({ path: `${OUT}/m2-ios-hint.png` });
  await page.click("text=Got it");
  await gone(page, "text=Add Pitches to your Home Screen");
  await page.reload();
  await page.waitForSelector("text=No songs yet.");
  check("dismissed hint stays hidden", await gone(page, "text=Add Pitches to your Home Screen"));
  await page.context().close();
}

// ---------- Upgrade: M1 (v1) database keeps songs ----------
{
  const { page } = await newPage({ viewport: { width: 800, height: 800 } });
  await page.goto(BASE + "manifest.webmanifest");
  await page.evaluate(async () => {
    // Dexie stores version(1) as IndexedDB version 10.
    const req = indexedDB.open("music-pitches", 10);
    req.onupgradeneeded = () => {
      const db = req.result;
      const songs = db.createObjectStore("songs", { keyPath: "id" });
      songs.createIndex("title", "title");
      songs.createIndex("updatedAt", "updatedAt");
      const lists = db.createObjectStore("setLists", { keyPath: "id" });
      lists.createIndex("name", "name");
      lists.createIndex("updatedAt", "updatedAt");
    };
    await new Promise((r) => (req.onsuccess = r));
    const db = req.result;
    const tx = db.transaction("songs", "readwrite");
    tx.objectStore("songs").put({ id: "m1", title: "From M1", notes: [{ pitch: "C4" }], createdAt: 1, updatedAt: 1 });
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await page.goto(BASE);
  await page.waitForSelector(".song-title:text('From M1')", { timeout: 5000 }).catch(() => {});
  check("M1 songs survive the upgrade", await shows(page, ".song-title:text('From M1')"));
  await page.context().close();
}

check("no page errors", errors.length === 0, errors.join(" | "));
console.log(results.join("\n"));
if (results.some((r) => r.startsWith("FAIL"))) process.exitCode = 1;
await browser.close();
