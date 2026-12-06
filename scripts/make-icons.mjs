// Generates the PWA icons in public/ (no image tools needed).
// Run: node scripts/make-icons.mjs
// Design: navy square, gold circular "pitch pipe" ring with a small center dot.
// The art sits inside the central 60% so it survives maskable cropping.

import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const BG = [0x14, 0x1b, 0x2d];
const GOLD = [0xe8, 0xa9, 0x3a];

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size) {
  const c = size / 2;
  const rOuter = size * 0.28;
  const rInner = size * 0.2;
  const rDot = size * 0.07;
  const raw = Buffer.alloc(size * (size * 3 + 1));
  const SS = 4; // supersampling for smooth edges
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      let cover = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const d = Math.hypot(x + (sx + 0.5) / SS - c, y + (sy + 0.5) / SS - c);
          if ((d <= rOuter && d >= rInner) || d <= rDot) cover++;
        }
      }
      const a = cover / (SS * SS);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(BG[i] * (1 - a) + GOLD[i] * a);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

writeFileSync("public/icon-192.png", png(192));
writeFileSync("public/icon-512.png", png(512));
writeFileSync("public/apple-touch-icon.png", png(180));
writeFileSync(
  "public/favicon.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#141b2d"/><circle cx="32" cy="32" r="15.4" fill="none" stroke="#e8a93a" stroke-width="5.1"/><circle cx="32" cy="32" r="4.5" fill="#e8a93a"/></svg>\n`,
);
console.log("Icons written to public/");
