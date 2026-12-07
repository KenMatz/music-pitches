// End-to-end check of M3. Usage: node m3.mjs [baseURL]
import { chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BASE = process.argv[2] ?? "http://localhost:4173/";
const OUT = fileURLToPath(new URL("./out", import.meta.url));
mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`);
const shows = (page, sel) => page.waitForSelector(sel, { timeout: 3000 }).then(() => true, () => false);
const gone = (page, sel) => page.waitForSelector(sel, { state: "hidden", timeout: 3000 }).then(() => true, () => false);

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];

const instrument = () => {
  window.__log = [];
  const t0 = performance.now();
  const log = (e) => window.__log.push([Math.round(performance.now() - t0), e]);
  window.__mark = log;
  const origOsc = AudioContext.prototype.createOscillator;
  AudioContext.prototype.createOscillator = function () {
    const o = origOsc.call(this);
    const origStart = o.start.bind(o);
    o.start = (when) => (log(`osc ${o.frequency.value.toFixed(1)}`), origStart(when));
    return o;
  };
  const synth = window.speechSynthesis;
  const origSpeak = synth.speak.bind(synth);
  synth.speak = (u) => {
    log(`speak "${u.text}"`);
    if (u.text.trim()) setTimeout(() => u.onend && u.onend(new Event("end")), 300);
    return origSpeak(u);
  };
  // Fake wake lock so we can count requests and releases.
  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: {
      request: async (type) => {
        log(`wakelock request ${type}`);
        return { release: async () => log("wakelock release"), released: false, type };
      },
    },
  });
};

async function newPage(contextOpts = {}) {
  const context = await browser.newContext({ acceptDownloads: true, ...contextOpts });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(instrument);
  return { context, page };
}
const logOf = (page) => page.evaluate(() => window.__log);
const clearLog = (page) => page.evaluate(() => (window.__log = []));
const count = async (page) => (await page.textContent(".perform-count"))?.trim();

const SONGS = [
  ["s1", "Amazing Grace", ["G3", "D4"]],
  ["s2", "Brother Can You Spare", ["C3", "E3", "G3"]],
  ["s3", "Come Fly With Me", ["F3", "A3"]],
  ["s4", "Danny Boy", ["Eb3", "G3", "Bb3"]],
];
const backup = {
  app: "music-pitches",
  formatVersion: 1,
  exportedAt: new Date().toISOString(),
  songs: SONGS.map(([id, title, pitches]) => ({ id, title, notes: pitches.map((pitch) => ({ pitch })), createdAt: 1, updatedAt: 1 })),
  setLists: [],
};

async function loadSongs(page) {
  await page.goto(BASE);
  await page.click("button[aria-label='Settings']");
  await page.setInputFiles("input[type=file]", { name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await page.click("text=Merge");
  await page.waitForSelector("text=Merged 4 songs.");
  await page.click("text=Done");
}

const rowTitles = (page) => page.$$eval(".set-row .song-title", (els) => els.map((e) => e.textContent));

// ---------------- Desktop: set lists + mock concert ----------------
{
  const { page } = await newPage({ viewport: { width: 1000, height: 900 } });
  await loadSongs(page);

  await page.click("role=tab[name='Set lists']");
  check("set lists tab empty state", await shows(page, "text=No set lists yet."));
  await page.click("text=+ New set list");
  await page.waitForSelector("h1:text('Set list')");
  check("Perform disabled when empty", await page.isDisabled("text=▶ Perform"));
  await page.fill('input[placeholder="e.g. Spring Concert 2027"]', "Spring Concert");

  await page.click("text=+ Add songs");
  for (const t of ["Come Fly With Me", "Amazing Grace", "Danny Boy"]) await page.click(`.pick:has-text("${t}")`);
  await page.waitForFunction(() => document.querySelectorAll(".set-row").length === 3);
  check("songs added in tap order", (await rowTitles(page)).join("|") === "Come Fly With Me|Amazing Grace|Danny Boy", (await rowTitles(page)).join("|"));
  await page.click('.pick:has-text("Amazing Grace")');
  await page.waitForFunction(() => document.querySelectorAll(".set-row").length === 2);
  check("tapping again removes", (await rowTitles(page)).join("|") === "Come Fly With Me|Danny Boy");
  await page.click('.pick:has-text("Amazing Grace")');
  await page.click('.pick:has-text("Brother Can You Spare")');
  await page.click(".picker >> text=Done");
  await page.waitForFunction(() => document.querySelectorAll(".set-row").length === 4);

  // Reorder: buttons and drag.
  await page.click("button[aria-label='Move Danny Boy down']");
  await page.waitForFunction(() => document.querySelectorAll(".set-row .song-title")[1]?.textContent === "Amazing Grace");
  check("▼ moves down", (await rowTitles(page)).join("|") === "Come Fly With Me|Amazing Grace|Danny Boy|Brother Can You Spare");
  // Drag "Amazing Grace" (row 2) to the top by its handle.
  const h = await page.locator(".drag-handle").nth(1).boundingBox();
  const top = await page.locator(".set-row").nth(0).boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2 - 8, { steps: 3 });
  await page.mouse.move(h.x + h.width / 2, top.y + 4, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const afterDrag = (await rowTitles(page)).join("|");
  check("drag handle reorders", afterDrag === "Amazing Grace|Come Fly With Me|Danny Boy|Brother Can You Spare", afterDrag);
  await page.click("button[aria-label='Move Brother Can You Spare up']");
  await page.waitForFunction(() => document.querySelectorAll(".set-row .song-title")[2]?.textContent === "Brother Can You Spare");
  await page.click("button[aria-label='Remove Danny Boy from set list']");
  await page.waitForFunction(() => document.querySelectorAll(".set-row").length === 3);
  await page.click("text=+ Add songs");
  await page.click('.pick:has-text("Danny Boy")');
  await page.click(".picker >> text=Done");
  await page.waitForFunction(() => document.querySelectorAll(".set-row").length === 4);
  const finalOrder = (await rowTitles(page)).join("|");
  check("▲, ✕ and re-add", finalOrder === "Amazing Grace|Come Fly With Me|Brother Can You Spare|Danny Boy", finalOrder);

  await page.click("text=‹ Back");
  check("set list listed with count", await shows(page, ".song:has-text('Spring Concert'):has-text('4 songs')"));
  await page.reload();
  await page.click("role=tab[name='Set lists']");
  await page.click("button[aria-label='Open set list Spring Concert']");
  await page.waitForFunction(() => document.querySelectorAll(".set-row").length === 4);
  check("set list saved across reload", (await rowTitles(page)).join("|") === finalOrder);

  // ---- Mock concert ----
  await clearLog(page);
  await page.click("text=▶ Perform");
  await page.waitForSelector(".perform-card");
  let log = await logOf(page);
  check("sound-check tone on entering", log.some(([, e]) => e === "osc 523.3"));
  check("wake lock requested", log.some(([, e]) => e === "wakelock request screen"));
  check("shows screen stays on", await shows(page, "text=Screen stays on"));
  check("sound check notice", await shows(page, "text=did you hear a short tone?"));
  await page.click("text=Sound is OK");
  check("starts at song 1", (await count(page)) === "Song 1 of 4");
  check("up next lists following songs", (await page.textContent(".perform-upnext")).includes("Brother Can You Spare"));
  await page.screenshot({ path: `${OUT}/m3-perform-desktop.png` });

  // Play via tap.
  await clearLog(page);
  await page.click(".perform-card");
  await page.waitForFunction(() => window.__log.some(([, e]) => e === 'speak "Amazing Grace"'), null, { timeout: 8000 });
  log = await logOf(page);
  check("tap card plays notes then title", log.filter(([, e]) => e.startsWith("osc")).map(([, e]) => e).join(",") === "osc 196.0,osc 293.7");
  await gone(page, ".perform-card.playing");
  check("no auto-advance by default", (await count(page)) === "Song 1 of 4");

  // Pedal / keyboard.
  await page.keyboard.press("PageDown");
  check("PageDown = next", (await count(page)) === "Song 2 of 4");
  await page.keyboard.press("ArrowRight");
  check("→ = next", (await count(page)) === "Song 3 of 4");
  await page.keyboard.press("PageUp");
  check("PageUp = previous", (await count(page)) === "Song 2 of 4");
  await clearLog(page);
  await page.keyboard.press("Space");
  check("Space plays (once)", await shows(page, ".perform-card.playing"));
  await page.waitForTimeout(400);
  await page.keyboard.press("Space");
  check("Space again stops", await gone(page, ".perform-card.playing"));
  await page.waitForTimeout(4000);
  check("no title after stop", !(await logOf(page)).some(([, e]) => e.startsWith('speak "Brother')));
  // Focused button + Space must not double-toggle.
  await page.focus("button[aria-label='Next song']");
  await page.keyboard.press("Space");
  check("Space with a button focused still plays", await shows(page, ".perform-card.playing"));
  check("…and didn't press that button", (await count(page)) === "Song 2 of 4");
  await page.keyboard.press("Enter");
  check("Enter stops", await gone(page, ".perform-card.playing"));

  // Next during playback stops it.
  await page.click(".perform-card");
  await page.click("text=Next ▶");
  check("Next stops playback and moves", (await gone(page, ".perform-card.playing")) && (await count(page)) === "Song 3 of 4");
  await page.click("text=Next ▶");
  check("last song", (await count(page)) === "Song 4 of 4" && (await shows(page, "text=Last song of the set.")));
  check("Next disabled at end", await page.isDisabled("button[aria-label='Next song']"));

  // Wake lock re-acquired when the page becomes visible again.
  await clearLog(page);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForTimeout(100);
  check("wake lock re-acquired on visibility", (await logOf(page)).some(([, e]) => e === "wakelock request screen"));

  // Back gesture is guarded.
  await page.goBack();
  check("Back stays in performance mode", (await shows(page, "text=Still in performance mode")) && (await page.isVisible(".perform-card")));

  // Escape asks.
  page.once("dialog", (d) => d.dismiss());
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  check("Escape + cancel stays", await page.isVisible(".perform-card"));

  // Short press doesn't exit; holding does.
  const hb = await page.locator(".hold-exit").boundingBox();
  await page.mouse.move(hb.x + 10, hb.y + 10);
  await page.mouse.down();
  await page.waitForTimeout(250);
  await page.mouse.up();
  await page.waitForTimeout(800);
  check("short press doesn't exit", await page.isVisible(".perform-card"));
  await clearLog(page);
  await page.mouse.down();
  await page.waitForTimeout(1000);
  await page.mouse.up();
  check("hold exits to the set list", await shows(page, "h1:text('Set list')"));
  check("wake lock released on exit", (await logOf(page)).some(([, e]) => e === "wakelock release"));

  // Auto-advance.
  await page.click("text=‹ Back");
  await page.click("button[aria-label='Settings']");
  await page.click(".check input");
  await page.waitForFunction(() => document.querySelector(".check input").checked);
  await page.click("text=Done");
  await page.click("role=tab[name='Set lists']");
  await page.click("button[aria-label='Open set list Spring Concert']");
  await page.click("text=▶ Perform");
  await page.click(".perform-card");
  await page.waitForFunction(() => document.querySelector(".perform-count")?.textContent?.includes("Song 2"), null, { timeout: 8000 }).catch(() => {});
  check("auto-advance after a song finishes", (await count(page)) === "Song 2 of 4");
  await page.click(".perform-card");
  await page.waitForTimeout(300);
  await page.click(".perform-card"); // stop
  await page.waitForTimeout(4000);
  check("stopping doesn't auto-advance", (await count(page)) === "Song 2 of 4");
  page.once("dialog", (d) => d.accept());
  await page.keyboard.press("Escape");
  check("Escape + OK exits", await shows(page, "h1:text('Set list')"));

  // Delete a song that's in the set list.
  await page.click("text=‹ Back");
  await page.click("role=tab[name='Songs']");
  await page.click("button[aria-label='Edit Danny Boy']");
  let msg = "";
  page.once("dialog", (d) => ((msg = d.message()), d.accept()));
  await page.click("text=Delete song");
  await page.waitForSelector("text=+ Add song");
  check("delete warns which set lists", msg.includes("Spring Concert"), msg.replace(/\n/g, " "));
  await page.click("role=tab[name='Set lists']");
  check("song removed from the set list", await shows(page, ".song:has-text('Spring Concert'):has-text('3 songs')"));

  // Delete the set list; songs stay.
  await page.click("button[aria-label='Open set list Spring Concert']");
  page.once("dialog", (d) => d.accept());
  await page.click("text=Delete set list");
  check("set list deleted", await shows(page, "text=No set lists yet."));
  await page.click("role=tab[name='Songs']");
  check("songs stay in library", (await page.$$(".song")).length === 3);
  await page.context().close();
}

// ---------------- Phone: performance layout + share sheet ----------------
{
  const { page } = await newPage({ ...devices["Pixel 7"] });
  await page.addInitScript(() => {
    window.__shareMode = "ok";
    navigator.canShare = (d) => !!d?.files?.length;
    navigator.share = async (d) => {
      window.__mark(`share ${d.files.map((f) => f.name + ":" + f.type).join(",")}`);
      if (window.__shareMode === "abort") throw new DOMException("cancelled", "AbortError");
    };
  });
  await loadSongs(page);
  await page.click("role=tab[name='Set lists']");
  await page.click("text=+ New set list");
  await page.fill('input[placeholder="e.g. Spring Concert 2027"]', "Gala");
  await page.click("text=+ Add songs");
  for (const [, t] of SONGS) await page.click(`.pick:has-text("${t}")`);
  await page.click(".picker >> text=Done");
  await page.click("text=▶ Perform");
  await page.click("text=Sound is OK");
  await page.click("text=Next ▶");
  await page.click(".perform-card");
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/m3-perform-phone.png` });
  check("phone: card and nav fit on screen", await page.evaluate(() => {
    const nav = document.querySelector(".perform-nav").getBoundingClientRect();
    return nav.bottom <= window.innerHeight;
  }));
  page.once("dialog", (d) => d.accept());
  await page.keyboard.press("Escape");
  await page.click("text=‹ Back");

  // Share sheet: cancelled share doesn't count as a backup.
  await page.evaluate(() => (window.__shareMode = "abort"));
  await clearLog(page);
  await page.click("text=Back up now");
  await page.waitForTimeout(300);
  check("phone: Back up now opens the share sheet", (await logOf(page)).some(([, e]) => /^share music-pitches-backup-.*\.json:application\/json$/.test(e)));
  check("phone: cancelled share keeps the reminder", await page.isVisible("text=Back up your songs"));
  await page.evaluate(() => (window.__shareMode = "ok"));
  await page.click("text=Back up now");
  check("phone: completed share clears the reminder", await gone(page, "text=Back up your songs"));
  await page.click("button[aria-label='Settings']");
  check("phone: backup time recorded", await shows(page, "text=Last backup:"));
  await page.context().close();
}

check("no page errors", errors.length === 0, errors.join(" | "));
console.log(results.join("\n"));
if (results.some((r) => r.startsWith("FAIL"))) process.exitCode = 1;
await browser.close();
