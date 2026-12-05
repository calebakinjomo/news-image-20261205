// THE WORLD — Saturday 5 December 2026
// One image summing up the world's news of 5 December 2026.
// Procedurally drawn: a newspaper front page. Node 22 stdlib only, no
// network, deterministic output (byte-identical on every run).
//
// Lead: Russian strikes hit Kyiv — 25 dead, German embassy damaged.
// Also: Warren Buffett dies at 96; Bitcoin crashes below $50,000;
// blast kills 5 at Russia's Sarov nuclear centre; Kim Jong Un returns
// home after his China trip. Ticker: Fort Hood execution, Bolton jailed,
// Papua riots, India rate rise.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
const PAPER: RGB = [245, 239, 224];
const PANEL: RGB = [255, 253, 244];
const INK: RGB = [17, 17, 17];
const RED: RGB = [179, 32, 42];
const BLUE: RGB = [31, 78, 121];
const ORANGE: RGB = [232, 134, 46];
const YELLOW: RGB = [245, 197, 66];
const GREY: RGB = [120, 116, 104];
const LIGHTGREY: RGB = [210, 205, 190];

type RGB = [number, number, number];

// ------------------------------------------------------------------ canvas
const px = new Uint8Array(W * H * 3);
function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}
function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
    }
  }
}
function hline(x: number, y: number, w: number, c: RGB): void {
  fillRect(x, y, w, 1, c);
}
function vline(x: number, y: number, h: number, c: RGB): void {
  fillRect(x, y, 1, h, c);
}
function strokeRect(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}
function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) setPixel(x, y, c);
    }
  }
}
function ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
  for (let y = cy - r - t; y <= cy + r + t; y++) {
    for (let x = cx - r - t; x <= cx + r + t; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (Math.abs(d - r) <= t / 2) setPixel(x, y, c);
    }
  }
}
function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    setPixel(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}
function thickLine(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const half = Math.floor(t / 2);
  for (let a = -half; a <= half; a++) {
    for (let b = -half; b <= half; b++) {
      line(x0 + a, y0 + b, x1 + a, y1 + b, c);
    }
  }
}

// ------------------------------------------------------- 5x7 bitmap font
// Each glyph: 7 rows of 5 characters, '#' = ink, '.' = empty.
const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "##..#", "#.#.#", "#..##", "#..##", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".....", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".....", ".##..", ".#..."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  ":": [".....", "..#..", ".....", ".....", "..#..", ".....", "....."],
  $: ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."],
  "%": ["##..#", "##.#.", "...#.", "..#..", ".#...", "#.##.", "#..##"],
  "'": ["..#..", "..#..", "..#..", ".....", ".....", ".....", "....."],
  "/": ["....#", "...#.", "...#.", "..#..", ".#...", ".#...", "#...."],
  "\u2022": [".....", ".....", ".###.", ".###.", ".###.", ".....", "....."],
};

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}
function drawText(s: string, x: number, y: number, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] ?? FONT[" "];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === "#") {
          fillRect(cx + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}
function drawTextCentered(s: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(s, cx - Math.floor(textWidth(s, scale) / 2), y, scale, c);
}

// ------------------------------------------------------------------ PNG out
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function writePng(file: string): void {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, png);
}

// ------------------------------------------------------------------ layout
// Paper + frame
fillRect(0, 0, W, H, PAPER);
strokeRect(8, 8, W - 16, H - 16, 3, INK);
strokeRect(16, 16, W - 32, H - 32, 1, INK);

// Masthead
drawTextCentered("THE WORLD", 512, 34, 11, INK);
hline(32, 124, 960, 3);
hline(32, 130, 960, 1);
drawTextCentered("SATURDAY 5 DECEMBER 2026", 512, 140, 4, INK);
drawText("NO. 339", 36, 148, 2, INK);
drawText("ONE PAGE.", 1024 - 36 - textWidth("ONE PAGE.", 2), 148, 2, INK);

// ---- Lead panel: Kyiv strikes --------------------------------------
const lead = { x: 32, y: 176, w: 960, h: 336 };
fillRect(lead.x, lead.y, lead.w, lead.h, PANEL);
strokeRect(lead.x, lead.y, lead.w, lead.h, 3, INK);
drawText("KYIV UNDER FIRE", lead.x + 20, lead.y + 16, 3, RED);
drawTextCentered("RUSSIAN STRIKES HIT KYIV", 512, lead.y + 52, 6, INK);
// Death toll in red so the lead's human cost reads first at a glance.
const sub = "25 DEAD AS GERMAN EMBASSY DAMAGED";
const subLead = "25 DEAD";
const subX = 512 - Math.floor(textWidth(sub, 3) / 2);
drawText(subLead, subX, lead.y + 106, 3, RED);
drawText(" AS GERMAN EMBASSY DAMAGED", subX + textWidth(subLead, 3), lead.y + 106, 3, INK);
// Skyline + explosion, bottom of the panel
const base = lead.y + lead.h - 14;
const buildings: Array<[number, number, number]> = [
  [52, 90, 70], [128, 130, 64], [198, 100, 80], [284, 150, 58],
  [348, 118, 76], [430, 140, 60], [496, 96, 84], [586, 128, 66],
  [658, 108, 74], [738, 138, 58],
];
for (const [bx, bh, bw] of buildings) {
  fillRect(bx, base - bh, bw, bh, INK);
  // lit windows
  for (let wy = base - bh + 12; wy < base - 14; wy += 22) {
    for (let wx = bx + 10; wx < bx + bw - 8; wx += 20) {
      fillRect(wx, wy, 7, 9, PAPER);
    }
  }
}
// Explosion burst over the skyline (right side, below the subhead)
const ex = 845;
const ey = base - 130;
fillCircle(ex, ey, 52, ORANGE);
fillCircle(ex, ey, 36, YELLOW);
fillCircle(ex, ey, 18, PANEL);
for (let a = 0; a < 8; a++) {
  const ang = (a * Math.PI) / 4;
  const x1 = ex + Math.round(Math.cos(ang) * 56);
  const y1 = ey + Math.round(Math.sin(ang) * 56);
  const x2 = ex + Math.round(Math.cos(ang) * 78);
  const y2 = ey + Math.round(Math.sin(ang) * 78);
  thickLine(x1, y1, x2, y2, 5, ORANGE);
}
// Smoke puffs
fillCircle(705, base - 168, 20, GREY);
fillCircle(748, base - 184, 16, GREY);
fillCircle(905, base - 176, 18, GREY);

// ---- Row 2: Buffett + Bitcoin --------------------------------------
const row2 = { y: 528, h: 220 };
const pA = { x: 32, w: 464 };
const pB = { x: 528, w: 464 };

// Panel A — Buffett obituary
fillRect(pA.x, row2.y, pA.w, row2.h, PANEL);
strokeRect(pA.x, row2.y, pA.w, row2.h, 3, INK);
drawText("OBITUARY", pA.x + 18, row2.y + 14, 2, RED);
drawTextCentered("BUFFETT DEAD", 264, row2.y + 44, 5, INK);
drawTextCentered("AT 96", 264, row2.y + 84, 5, INK);
drawTextCentered("ORACLE OF OMAHA", 264, row2.y + 128, 3, INK);
// Portrait silhouette + dollar coin
fillCircle(150, row2.y + 178, 22, INK); // head
fillRect(112, row2.y + 196, 76, 18, INK); // shoulders
fillCircle(360, row2.y + 186, 26, YELLOW);
ring(360, row2.y + 186, 26, 3, INK);
drawTextCentered("$", 360, row2.y + 168, 3, INK);

// Panel B — Bitcoin crash
fillRect(pB.x, row2.y, pB.w, row2.h, PANEL);
strokeRect(pB.x, row2.y, pB.w, row2.h, 3, INK);
drawText("MARKETS", pB.x + 18, row2.y + 14, 2, RED);
drawTextCentered("BITCOIN CRASHES", 760, row2.y + 44, 4, INK);
drawTextCentered("BELOW $50,000", 760, row2.y + 80, 4, INK);
drawTextCentered("CRYPTO FEAR AT RECORD LOW", 760, row2.y + 122, 2, INK);
// Falling coin with down arrow
fillCircle(760, row2.y + 182, 26, ORANGE);
ring(760, row2.y + 182, 26, 3, INK);
drawTextCentered("B", 760, row2.y + 164, 3, PANEL);
thickLine(830, row2.y + 150, 830, row2.y + 196, 5, RED);
line(818, row2.y + 184, 830, row2.y + 198, RED);
line(842, row2.y + 184, 830, row2.y + 198, RED);

// ---- Row 3: Sarov blast + Kim returns ------------------------------
const row3 = { y: 764, h: 164 };
const pC = { x: 32, w: 464 };
const pD = { x: 528, w: 464 };

// Panel C — Sarov nuclear blast
fillRect(pC.x, row3.y, pC.w, row3.h, PANEL);
strokeRect(pC.x, row3.y, pC.w, row3.h, 3, INK);
drawText("RUSSIA", pC.x + 18, row3.y + 12, 2, RED);
drawTextCentered("BLAST KILLS 5 AT", 264, row3.y + 38, 3, INK);
drawTextCentered("RUSSIAN NUCLEAR SITE", 264, row3.y + 64, 3, INK);
drawTextCentered("NO RADIATION RISK", 264, row3.y + 94, 2, INK);
// Atom icon
fillCircle(96, row3.y + 132, 5, INK);
ring(96, row3.y + 132, 18, 2, BLUE);
line(80, row3.y + 118, 112, row3.y + 146, BLUE);
line(112, row3.y + 118, 80, row3.y + 146, BLUE);
drawText("SAROV", 130, row3.y + 124, 2, INK);

// Panel D — Kim returns home
fillRect(pD.x, row3.y, pD.w, row3.h, PANEL);
strokeRect(pD.x, row3.y, pD.w, row3.h, 3, INK);
drawText("ASIA", pD.x + 18, row3.y + 12, 2, RED);
drawTextCentered("KIM RETURNS HOME", 760, row3.y + 38, 3, INK);
drawTextCentered("AFTER CHINA TRIP", 760, row3.y + 64, 3, INK);
drawTextCentered("FIRST STATE VISIT IN 15 YEARS", 760, row3.y + 94, 2, INK);
// Two flags on poles
fillRect(600, row3.y + 118, 3, 34, INK);
fillRect(603, row3.y + 118, 46, 24, RED);
fillCircle(616, row3.y + 130, 4, YELLOW);
fillRect(668, row3.y + 118, 3, 34, INK);
fillRect(671, row3.y + 118, 46, 24, BLUE);
fillRect(671, row3.y + 126, 46, 8, PANEL);
drawText("BEIJING - PYONGYANG", 730, row3.y + 126, 2, INK);

// ---- Footer ticker --------------------------------------------------
fillRect(24, 944, 976, 56, INK);
drawTextCentered(
  "FORT HOOD EXECUTION \u2022 BOLTON JAILED \u2022 PAPUA RIOTS KILL 62 \u2022 INDIA RATE 6%",
  512,
  963,
  2,
  PANEL,
);

// ------------------------------------------------------------------ main
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
writePng(path.join(outDir, "entry.png"));
console.log("wrote", path.join(outDir, "entry.png"));
