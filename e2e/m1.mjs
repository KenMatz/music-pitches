// End-to-end check of M1. Usage: node m1.mjs [baseURL]
import { chromium, devices } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BASE = process.argv[2] ?? "http://localhost:4173/";
const OUT = fileURLToPath(new URL("./out", import.meta.url));
mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, extra = "") => {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`);
};


// Wait up to 3 s for an element to appear / disappear; returns true/false.
const shows = (page, sel) => page.waitForSelector(sel, { timeout: 3000 }).then(() => true, () => false);
const gone = (page, sel) => page.waitForSelector(sel, { state: "hidden", timeout: 3000 }).then(() => true, () => false);

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const context = await browser.newContext({ ...devices["iPhone 13"], acceptDownloads: true, defaultBrowserType: undefined });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

// Record audio + speech activity.
await page.addInitScript(() => {
  window.__log = [];
  const t0 = performance.now();
  const log = (e) => window.__log.push([Math.round(performance.now() - t0), e]);
  const origOsc = AudioContext.prototype.createOscillator;
  AudioContext.prototype.createOscillator = function () {
    const o = origOsc.call(this);
    const origStart = o.start.bind(o);
    o.start = (when) => {
      log(`osc ${o.frequency.value.toFixed(1)}Hz at+${(when - this.currentTime).toFixed(2)}s`);
      return origStart(when);
    };
    return o;
  };
  const synth = window.speechSynthesis;
  const origSpeak = synth.speak.bind(synth);
  synth.speak = (u) => {
    log(`speak "${u.text}" vol=${u.volume}`);
    // Headless has no voices; simulate a short utterance finishing.
    if (u.text.trim()) setTimeout(() => u.onend && u.onend(new Event("end")), 300);
    return origSpeak(u);
  };
  synth.cancel = ((orig) => () => { log("cancel"); return orig(); })(synth.cancel.bind(synth));
});

await page.goto(BASE);
await page.waitForSelector("text=No songs yet.");
check("empty state shown", true);

// Add a song with a missing-octave note and a bad token.
await page.click("text=+ Add song");
await page.fill('input[placeholder="e.g. Shenandoah"]', "Shenandoah");
await page.fill('#notes-text', "Bb2, F3 d4 bb Q7");
check("bad token reported", await shows(page, 'text="Q7" isn\'t a note'));
check("assumed octave warned", await shows(page, "text=octave 4 was assumed"));
await page.click("text=Save");
check("save blocked while invalid", await shows(page, "text=New song"));
await page.fill('#notes-text', "Bb2 F3 D4 Bb4");
const chips = await page.$$eval(".chip", (els) => els.map((e) => e.textContent));
check("chips render with symbols", chips.join(",") === "B♭2,F3,D4,B♭4", chips.join(","));
await page.screenshot({ path: `${OUT}/editor.png` });
await page.click("text=Save");
await page.waitForSelector(".song-title:text('Shenandoah')");
check("song saved and listed", true);

// Second song for search.
await page.click("text=+ Add song");
await page.fill('input[placeholder="e.g. Shenandoah"]', "Ubi Caritas");
await page.fill('#notes-text', "C4");
await page.click("text=Save");
await page.waitForSelector(".song-title:text('Ubi Caritas')");
const titles = await page.$$eval(".song-title", (els) => els.map((e) => e.textContent));
check("alphabetical order", titles.join("|") === "Shenandoah|Ubi Caritas", titles.join("|"));
await page.fill(".search", "ubi");
check("search filters", (await page.$$(".song")).length === 1);
await page.fill(".search", "");

// Playback: tones in order, then speech, then idle.
await page.evaluate(() => (window.__log = []));
await page.click("button[aria-label='Play Shenandoah']");
check("playing state shown", await shows(page, ".song.playing"));
await page.waitForFunction(() => window.__log.some(([, e]) => e.startsWith('speak "Shenandoah"')), null, { timeout: 10000 });
await page.waitForSelector(".song.playing", { state: "detached", timeout: 5000 });
const log = await page.evaluate(() => window.__log);
const oscs = log.filter(([, e]) => e.startsWith("osc"));
const speakIdx = log.findIndex(([, e]) => e.startsWith('speak "Shenandoah"'));
const lastOscIdx = log.findLastIndex(([, e]) => e.startsWith("osc"));
check("4 tones scheduled", oscs.length === 4, oscs.map(([, e]) => e).join("; "));
check(
  "frequencies Bb2 F3 D4 Bb4",
  oscs.map(([, e]) => e.split(" ")[1]).join(",") === "116.5Hz,174.6Hz,293.7Hz,466.2Hz",
);
check("silent priming utterance on tap", log.some(([, e]) => e === 'speak " " vol=0'));
const speakT = log[speakIdx][0] - oscs[0][0];
check("title spoken ~0.2s after last tone ends (~5.8s after first)", speakIdx > lastOscIdx && speakT > 5600 && speakT < 6300, `${speakT}ms`);
check("returns to idle after speech", true);

// Tap again to stop.
await page.evaluate(() => (window.__log = []));
await page.click("button[aria-label='Play Shenandoah']");
await page.waitForTimeout(500);
await page.click("button[aria-label='Stop Shenandoah']");
check("tap again stops", await gone(page, ".song.playing"));
await page.waitForTimeout(6500);
check("no speech after stop", !(await page.evaluate(() => window.__log.some(([, e]) => e.startsWith('speak "Shen')))));

// Switching songs mid-playback.
await page.click("button[aria-label='Play Shenandoah']");
await page.waitForTimeout(300);
await page.click("button[aria-label='Play Ubi Caritas']");
const playingTitles = await page.$$eval(".song.playing .song-title", (els) => els.map((e) => e.textContent));
check("switching marks only new song playing", playingTitles.join() === "Ubi Caritas", playingTitles.join());
await page.waitForSelector(".song.playing", { state: "detached", timeout: 8000 });

// Edit + preview + persistence across reload.
await page.click("button[aria-label='Edit Ubi Caritas']");
await page.fill('#notes-text', "C4 E4 G4");
await page.click("text=▶ Preview");
check("preview plays in editor", await shows(page, "text=■ Stop"));
await page.click("text=Save");
await page.waitForSelector("text=+ Add song");
await page.reload();
await page.waitForSelector(".song-title:text('Ubi Caritas')");
const ubiNotes = await page.textContent(".song:has-text('Ubi Caritas') .song-notes");
check("edit persisted after reload", ubiNotes.replace(/\s+/g, " ") === "C4 E4 G4", ubiNotes);
await page.screenshot({ path: `${OUT}/library.png` });

// Export (backup lives in Settings since M2).
await page.click("button[aria-label='Settings']");
const [download] = await Promise.all([page.waitForEvent("download"), page.click("text=Export backup")]);
const path = `${OUT}/${download.suggestedFilename()}`;
await download.saveAs(path);
const backup = JSON.parse(readFileSync(path, "utf8"));
check("export file", backup.app === "music-pitches" && backup.songs.length === 2, download.suggestedFilename());
await page.click("text=Done");

// Delete, then import (merge) restores it.
await page.click("button[aria-label='Edit Shenandoah']");
page.once("dialog", (d) => d.accept());
await page.click("text=Delete song");
await page.waitForSelector("text=+ Add song");
check("delete works", (await page.$$(".song")).length === 1);
await page.click("button[aria-label='Settings']");
await page.setInputFiles("input[type=file]", path);
await page.click("text=Merge");
await page.waitForSelector("text=Merged 2 songs.");
await page.click("text=Done");
await page.waitForSelector(".song-title:text('Shenandoah')");
check("import merge restores", (await page.$$(".song")).length === 2);

// Bad import file.
await page.click("button[aria-label='Settings']");
await page.setInputFiles("input[type=file]", { name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"app":"nope"}') });
check("bad import rejected", await shows(page, "text=This isn't a Music Pitches backup file."));
await page.click("text=Done");

// Offline: service worker controls the page, reload while offline.
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
await context.setOffline(true);
await page.reload();
await page.waitForSelector(".song-title:text('Shenandoah')", { timeout: 10000 });
check("works offline after first load", true);
await context.setOffline(false);

const manifest = await (await fetch(BASE + "manifest.webmanifest")).json();
check("manifest installable fields", manifest.display === "standalone" && manifest.icons.length === 3);

check("no page errors", errors.length === 0, errors.join(" | "));
console.log(results.join("\n"));
if (results.some((r) => r.startsWith("FAIL"))) process.exitCode = 1;
await browser.close();
