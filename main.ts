// friday-force-push — one excuse for a Friday force-push to production.
//
// The judged entry is a single line. This program writes it to
// /output/entry.txt (plus a copy in out/entry.txt) and renders three
// poster screenshots with a stdlib-only PNG rasterizer (node:zlib and a
// hand-drawn 5x7 bitmap font): the 4:59pm moment, the git-graph carnage,
// and the Monday-morning aftermath.
//
// No dependencies. Deterministic: same bytes on every run.

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const LINE =
  "My coding agent force-pushed fix/checkout-FINAL-v3 (43 commits) over " +
  "main at 4:59pm Friday because I said 'ship it' — I meant the standup " +
  "notes; Priya in Support noticed before CI did.";

// ---------------------------------------------------------------- palette
const INK = [18, 22, 34];
const BG_TOP = [10, 16, 30];
const BG_BOT = [26, 34, 58];
const CREAM = [255, 244, 214];
const PAPER = [250, 247, 238];
const GREEN = [74, 222, 128];
const DARK_GREEN = [22, 101, 52];
const RED = [232, 64, 64];
const AMBER = [255, 176, 66];
const TEAL = [45, 196, 182];
const GREY = [150, 160, 186];
const PANEL = [17, 24, 44];
const LANE = [56, 68, 104];

// ------------------------------------------------------------------- font
// 5x7 bitmap glyphs; each glyph is 7 rows of 5 bits joined by "/".
// Display text is uppercased; the judged line keeps natural case in
// entry.txt. Every character drawn below has a glyph here — no tofu.
const GLYPHS = {
  A: "01110/10001/10001/11111/10001/10001/10001",
  B: "11110/10001/10001/11110/10001/10001/11110",
  C: "01110/10001/10000/10000/10000/10001/01110",
  D: "11100/10010/10001/10001/10001/10010/11100",
  E: "11111/10000/10000/11110/10000/10000/11111",
  F: "11111/10000/10000/11110/10000/10000/10000",
  G: "01110/10001/10000/10111/10001/10001/01111",
  H: "10001/10001/10001/11111/10001/10001/10001",
  I: "01110/00100/00100/00100/00100/00100/01110",
  J: "00111/00010/00010/00010/00010/10010/01100",
  K: "10001/10010/10100/11000/10100/10010/10001",
  L: "10000/10000/10000/10000/10000/10000/11111",
  M: "10001/11011/10101/10101/10001/10001/10001",
  N: "10001/11001/10101/10011/10001/10001/10001",
  O: "01110/10001/10001/10001/10001/10001/01110",
  P: "11110/10001/10001/11110/10000/10000/10000",
  Q: "01110/10001/10001/10001/10101/10010/01101",
  R: "11110/10001/10001/11110/10100/10010/10001",
  S: "01111/10000/10000/01110/00001/00001/11110",
  T: "11111/00100/00100/00100/00100/00100/00100",
  U: "10001/10001/10001/10001/10001/10001/01110",
  V: "10001/10001/10001/10001/10001/01010/00100",
  W: "10001/10001/10001/10101/10101/10101/01010",
  X: "10001/01010/00100/00100/00100/01010/10001",
  Y: "10001/10001/01010/00100/00100/00100/00100",
  Z: "11111/00001/00010/00100/01000/10000/11111",
  "0": "01110/10001/10011/10101/11001/10001/01110",
  "1": "00100/01100/00100/00100/00100/00100/01110",
  "2": "01110/10001/00001/00010/00100/01000/11111",
  "3": "11111/00010/00100/00010/00001/10001/01110",
  "4": "00010/00110/01010/10010/11111/00010/00010",
  "5": "11111/10000/11110/00001/00001/10001/01110",
  "6": "00110/01000/10000/11110/10001/10001/01110",
  "7": "11111/00001/00010/00100/01000/01000/01000",
  "8": "01110/10001/10001/01110/10001/10001/01110",
  "9": "01110/10001/10001/01111/00001/00010/01100",
  ".": "00000/00000/00000/00000/00000/01100/01100",
  ",": "00000/00000/00000/00000/01100/00100/01000",
  "'": "00100/00100/01000/00000/00000/00000/00000",
  '"': "01010/01010/01010/00000/00000/00000/00000",
  "!": "00100/00100/00100/00100/00100/00000/00100",
  "?": "01110/10001/00001/00010/00100/00000/00100",
  "-": "00000/00000/00000/01110/00000/00000/00000",
  ":": "00000/01100/01100/00000/01100/01100/00000",
  ";": "00000/01100/01100/00000/01100/00100/01000",
  "(": "00010/00100/01000/01000/01000/00100/00010",
  ")": "01000/00100/00010/00010/00010/00100/01000",
  "/": "00001/00001/00010/00100/01000/10000/10000",
  "+": "00000/00100/00100/01110/00100/00100/00000",
  "=": "00000/00000/01110/00000/01110/00000/00000",
  ">": "01000/00100/00010/00001/00010/00100/01000",
  "<": "00010/00100/01000/10000/01000/00100/00010",
  "#": "01010/01010/11111/01010/11111/01010/01010",
  "*": "00000/10101/01110/10101/00000/00000/00000",
  "_": "00000/00000/00000/00000/00000/00000/11111",
  " ": "00000/00000/00000/00000/00000/00000/00000",
};

// ----------------------------------------------------------------- canvas
function makeCanvas(w, h) {
  const px = Buffer.alloc(w * h * 3);
  const cv = { w, h, px };
  cv.set = (x, y, c) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 3;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
  };
  cv.rect = (x, y, rw, rh, c) => {
    for (let j = Math.max(0, y); j < Math.min(h, y + rh); j++)
      for (let i = Math.max(0, x); i < Math.min(w, x + rw); i++) cv.set(i, j, c);
  };
  cv.roundRect = (x, y, rw, rh, r, c) => {
    for (let j = y; j < y + rh; j++)
      for (let i = x; i < x + rw; i++) {
        const dx = Math.max(x + r - i, i - (x + rw - r - 1), 0);
        const dy = Math.max(y + r - j, j - (y + rh - r - 1), 0);
        if (dx * dx + dy * dy <= r * r) cv.set(i, j, c);
      }
  };
  cv.circle = (cx, cy, r, c) => {
    for (let j = cy - r; j <= cy + r; j++)
      for (let i = cx - r; i <= cx + r; i++)
        if ((i - cx) * (i - cx) + (j - cy) * (j - cy) <= r * r) cv.set(i, j, c);
  };
  cv.ring = (cx, cy, r, t, c) => {
    for (let j = cy - r; j <= cy + r; j++)
      for (let i = cx - r; i <= cx + r; i++) {
        const d = Math.sqrt((i - cx) * (i - cx) + (j - cy) * (j - cy));
        if (d <= r && d > r - t) cv.set(i, j, c);
      }
  };
  cv.line = (x0, y0, x1, y1, t, c) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let s = 0; s <= steps; s++)
      cv.circle(
        Math.round(x0 + ((x1 - x0) * s) / steps),
        Math.round(y0 + ((y1 - y0) * s) / steps),
        Math.max(1, Math.floor(t / 2)),
        c
      );
  };
  cv.gradient = (top, bot) => {
    for (let j = 0; j < h; j++) {
      const f = j / (h - 1);
      cv.rect(0, j, w, 1, [
        Math.round(top[0] + (bot[0] - top[0]) * f),
        Math.round(top[1] + (bot[1] - top[1]) * f),
        Math.round(top[2] + (bot[2] - top[2]) * f),
      ]);
    }
  };
  cv.textW = (s, scale) => s.length * 6 * scale - scale;
  cv.text = (s, x, y, scale, c) => {
    let cx = x;
    for (const raw of s.toUpperCase()) {
      const rows = (GLYPHS[raw] || GLYPHS["?"]).split("/");
      for (let r = 0; r < 7; r++)
        for (let col = 0; col < 5; col++)
          if (rows[r][col] === "1")
            cv.rect(cx + col * scale, y + r * scale, scale, scale, c);
      cx += 6 * scale;
    }
    return cx - x;
  };
  cv.textCentered = (s, cx, y, scale, c) =>
    cv.text(s, Math.round(cx - cv.textW(s, scale) / 2), y, scale, c);
  return cv;
}

// --------------------------------------------------------------- PNG out
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(cv) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cv.w, 0);
  ihdr.writeUInt32BE(cv.h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolor RGB
  const raw = Buffer.alloc(cv.h * (1 + cv.w * 3));
  for (let j = 0; j < cv.h; j++) {
    raw[j * (1 + cv.w * 3)] = 0; // filter: none
    cv.px.copy(raw, j * (1 + cv.w * 3) + 1, j * cv.w * 3, (j + 1) * cv.w * 3);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------- scene bits
// A wall clock stuck at the worst minute of the week.
function clock(cv, cx, cy, r) {
  cv.circle(cx, cy, r, CREAM);
  cv.ring(cx, cy, r, 10, RED);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    cv.circle(
      Math.round(cx + Math.sin(a) * (r - 26)),
      Math.round(cy - Math.cos(a) * (r - 26)),
      i % 3 === 0 ? 7 : 4,
      INK
    );
  }
  // 4:59 — hour hand near 5, minute hand one tick from the top.
  const hourA = ((4 + 59 / 60) / 12) * Math.PI * 2;
  const minA = (59 / 60) * Math.PI * 2;
  cv.line(cx, cy, cx + Math.sin(hourA) * r * 0.52, cy - Math.cos(hourA) * r * 0.52, 13, INK);
  cv.line(cx, cy, cx + Math.sin(minA) * r * 0.78, cy - Math.cos(minA) * r * 0.78, 9, RED);
  cv.circle(cx, cy, 11, RED);
}

function stamp(cv, x, y, word, c) {
  const scale = 5;
  const w = cv.textW(word, scale) + 48;
  const h = 7 * scale + 32;
  for (let t = 0; t < 5; t++) {
    cv.rect(x + t, y + t, w - 2 * t, 3, c);
    cv.rect(x + t, y + h - 3 - t, w - 2 * t, 3, c);
    cv.rect(x + t, y + t, 3, h - 2 * t, c);
    cv.rect(x + w - 3 - t, y + t, 3, h - 2 * t, c);
  }
  cv.text(word, x + 24, y + 16, scale, c);
  return { w, h };
}

function terminalBar(cv, x, y, w, h, cmd, result, resultColor) {
  cv.roundRect(x, y, w, h, 16, [8, 12, 24]);
  cv.circle(x + 30, y + 28, 9, RED);
  cv.circle(x + 62, y + 28, 9, AMBER);
  cv.circle(x + 94, y + 28, 9, GREEN);
  cv.text(cmd, x + 28, y + 56, 3, GREEN);
  cv.text(result, x + 28, y + 92, 3, resultColor);
}

// ------------------------------------------------------------ screenshot 1
// Hero: the whole excuse, huge, under a 4:59pm Friday clock.
function shotHero() {
  const cv = makeCanvas(1280, 800);
  cv.gradient(BG_TOP, BG_BOT);

  cv.text("FRIDAY - PRODUCTION - 4:59 PM", 56, 44, 4, AMBER);
  clock(cv, 1136, 118, 86);
  // production server, freshly overwritten, alarm lit
  cv.roundRect(1036, 248, 200, 252, 18, PANEL);
  for (let i = 0; i < 3; i++) {
    const y = 276 + i * 68;
    cv.roundRect(1056, y, 160, 48, 10, LANE);
    cv.circle(1082, y + 24, 9, i === 0 ? RED : GREEN);
    cv.rect(1108, y + 14, 84, 8, GREY);
    cv.rect(1108, y + 30, 56, 8, GREY);
  }
  cv.textCentered("PROD", 1136, 524, 4, RED);
  cv.textCentered("OVERWRITTEN", 1136, 568, 2, GREY);

  cv.roundRect(56, 104, 932, 512, 28, CREAM);
  const lines = [
    [["MY CODING AGENT", INK]],
    [["FORCE-PUSHED ", INK], ["FIX/", RED]],
    [["CHECKOUT-FINAL-V3", RED]],
    [["(43 COMMITS) OVER ", INK], ["MAIN", RED]],
    [["AT 4:59PM FRIDAY", INK]],
    [["BECAUSE I SAID ", INK], ['"SHIP IT"', TEAL]],
    [["I MEANT THE ", INK], ["STANDUP NOTES;", DARK_GREEN]],
    [["PRIYA IN SUPPORT", INK]],
    [["NOTICED BEFORE CI DID.", INK]],
  ];
  let ly = 136;
  for (const segments of lines) {
    let lx = 96;
    for (const [s, c] of segments) lx += cv.text(s, lx, ly, 5, c);
    ly += 54;
  }

  terminalBar(
    cv, 56, 644, 820, 128,
    "> GIT PUSH --FORCE ORIGIN MAIN",
    "REMOTE: MAIN UPDATED (FORCED)",
    RED
  );
  stamp(cv, 920, 664, "SHIPPED", RED);
  return cv;
}

// ------------------------------------------------------------ screenshot 2
// The git graph: one branch eats main, 43 commits deep, zero reviews.
function shotGraph() {
  const cv = makeCanvas(1280, 800);
  cv.gradient(BG_TOP, BG_BOT);
  cv.text("GIT LOG --GRAPH --ALL", 56, 42, 4, GREEN);
  cv.text("FRIDAY 4:59 PM", 900, 42, 4, AMBER);

  // lanes: main (left), fix/checkout-FINAL-v3 (middle), old main (right, dead)
  const lanes = [
    { x: 170, c: TEAL, label: "MAIN" },
    { x: 330, c: AMBER, label: "FIX/FINAL-V3" },
    { x: 490, c: GREY, label: "OLD MAIN" },
  ];
  for (const lane of lanes) {
    cv.line(lane.x, 150, lane.x, 660, 8, LANE);
    cv.textCentered(lane.label, lane.x, 108, 2, lane.c);
  }

  // commit dots down each lane
  for (let i = 0; i < 9; i++) {
    const y = 180 + i * 56;
    cv.circle(170, y, 17, i < 2 ? RED : TEAL);
    cv.circle(170, y, 8, INK);
    cv.circle(330, y + 24, 17, AMBER);
    cv.circle(330, y + 24, 8, INK);
    if (i < 7) {
      cv.circle(490, y + 10, 15, GREY);
      cv.circle(490, y + 10, 7, INK);
    }
  }
  // the force-push: v3 lane slams sideways into main at the top
  cv.line(330, 204, 196, 182, 14, RED);
  cv.line(196, 182, 226, 158, 12, RED);
  cv.line(196, 182, 232, 196, 12, RED);
  cv.text("FORCE!", 206, 226, 3, RED);
  // old main crossed out
  cv.line(430, 170, 552, 560, 10, RED);
  cv.line(552, 170, 430, 560, 10, RED);
  cv.textCentered("GONE", 490, 592, 4, RED);
  cv.textCentered("HEAD -> MAIN", 250, 700, 3, GREEN);

  // log panel
  cv.roundRect(620, 104, 604, 512, 24, PANEL);
  cv.text("THE 43 COMMITS", 656, 136, 4, CREAM);
  const rows = [
    ["A1B2C3", "WIP", GREY],
    ["D4E5F6", "FIX", GREY],
    ["07A8B9", "FIX FIX", GREY],
    ["C0D1E2", "FINAL", AMBER],
    ["F3A4B5", "FINAL V2", AMBER],
    ["C6D7E8", "FINAL V3 (REAL)", AMBER],
    ["F90A1B", "DO NOT MERGE YET", RED],
    ["2C3D4E", "SHIP IT??", TEAL],
  ];
  rows.forEach(([hash, msg, c], i) => {
    const y = 204 + i * 50;
    cv.circle(676, y + 10, 9, c);
    cv.text(hash, 702, y, 3, GREY);
    cv.text(msg, 838, y, 3, c);
  });
  cv.rect(656, 592, 532, 3, LANE);

  const stats = [
    ["43", "COMMITS", AMBER],
    ["1", "FORCE PUSH", RED],
    ["0", "REVIEWS", TEAL],
  ];
  stats.forEach(([big, small, c], i) => {
    const cx = 730 + i * 200;
    cv.textCentered(big, cx, 660, 6, c);
    cv.textCentered(small, cx, 714, 2, GREY);
  });
  return cv;
}

// ------------------------------------------------------------ screenshot 3
// Monday 9:03am: Priya noticed, CI is green, the rollback begins.
function shotMonday() {
  const cv = makeCanvas(1280, 800);
  cv.gradient(BG_TOP, BG_BOT);

  // calendar page
  cv.roundRect(56, 64, 400, 470, 24, PAPER);
  cv.roundRect(56, 64, 400, 108, 24, RED);
  cv.rect(56, 140, 400, 32, RED);
  cv.textCentered("MONDAY", 256, 92, 6, CREAM);
  cv.textCentered("9:03", 256, 216, 10, INK);
  cv.textCentered("AM", 256, 306, 5, GREY);
  cv.textCentered("62 HOURS LIVE", 256, 392, 3, RED);
  cv.textCentered("WEEKEND INCLUDED", 256, 432, 2, GREY);
  // coffee mug, third refill
  cv.roundRect(150, 584, 120, 104, 12, AMBER);
  cv.ring(292, 636, 34, 13, AMBER);
  cv.line(186, 560, 176, 520, 6, GREY);
  cv.line(228, 560, 238, 516, 6, GREY);
  cv.textCentered("COFFEE #3", 210, 714, 3, GREY);

  // incident channel
  cv.roundRect(512, 64, 712, 470, 24, PANEL);
  cv.text("#INCIDENT-CHECKOUT", 552, 96, 4, CREAM);
  cv.rect(552, 146, 632, 3, LANE);

  const msgs = [
    ["PRIYA (SUPPORT)", "WHY IS CHECKOUT", "FROM FRIDAY?", AMBER],
    ["CI", "ALL CHECKS PASSED", "9:07 AM - TOO LATE", GREEN],
    ["ME", "ROLLING BACK MAIN", "NOW. SORRY ALL.", TEAL],
  ];
  msgs.forEach(([who, l1, l2, c], i) => {
    const y = 176 + i * 118;
    cv.circle(592, y + 26, 26, c);
    cv.textCentered(who[0], 592, y + 12, 4, INK);
    cv.text(who, 640, y, 3, c);
    cv.text(l1, 640, y + 36, 3, CREAM);
    cv.text(l2, 640, y + 68, 3, GREY);
  });

  // rollback button + verdict stamp
  cv.roundRect(512, 572, 420, 96, 18, RED);
  cv.textCentered("ROLL BACK MAIN", 722, 604, 4, CREAM);
  stamp(cv, 976, 584, "MONDAY", AMBER);
  cv.text("THE NOTES WERE NEVER SHIPPED.", 512, 712, 3, GREY);
  return cv;
}

// -------------------------------------------------------------------- run
function writeEntry() {
  // The judge reads /output/entry.txt. A copy also lands in ./out so the
  // repository carries the exact judged text; either one alone suffices.
  const targets = ["/output/entry.txt", path.join(__dirname, "out", "entry.txt")];
  let written = null;
  let lastErr = null;
  for (const target of targets) {
    try {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, LINE + "\n", "utf8");
      if (!written) written = target;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!written) throw lastErr;
  return written;
}

function writeScreenshots() {
  const dir = path.join(__dirname, "screenshots");
  fs.mkdirSync(dir, { recursive: true });
  const shots = [
    ["01-friday-459pm.png", shotHero()],
    ["02-git-graph-carnage.png", shotGraph()],
    ["03-monday-aftermath.png", shotMonday()],
  ];
  for (const [name, cv] of shots) fs.writeFileSync(path.join(dir, name), encodePng(cv));
  return shots.map(([name]) => name);
}

const entryPath = writeEntry();
let shotNames = [];
try {
  shotNames = writeScreenshots();
} catch (err) {
  // Screenshots are for the repository; never fail the judged entry for them.
  console.error("screenshot render skipped:", err.message);
}
console.log(LINE);
console.log(`(${LINE.length} chars) written to ${entryPath}`);
if (shotNames.length) console.log("screenshots:", shotNames.join(", "));
