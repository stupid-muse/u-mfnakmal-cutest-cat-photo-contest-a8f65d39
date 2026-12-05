// Cutest Cat Photo Contest — entry program (v3)
// Butterfly on the head, head tuft, tail re-curved lower.
// Draws an original anime-style kitten illustration with a pure-Node
// stdlib rasterizer (no dependencies) and writes a PNG to /output/entry.png.
// Deterministic: no randomness, no time, no network.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const OUT = process.env.ENTRY_OUTPUT ?? "/output/entry.png";
const SIZE = 1024; // final image size
const SS = 2; // supersampling factor for smooth edges
const W = SIZE * SS;

type RGBA = { r: number; g: number; b: number; a: number };
const rgba = (r: number, g: number, b: number, a = 1): RGBA => ({ r, g, b, a });

class Canvas {
  buf = new Uint8ClampedArray(W * W * 4);
  // Scale user coordinates (1024 space) to buffer pixels.
  private sx(x: number) { return Math.round(x * SS); }
  private set(px: number, py: number, c: RGBA) {
    if (px < 0 || py < 0 || px >= W || py >= W) return;
    const i = (py * W + px) * 4;
    const a = c.a;
    const d = this.buf;
    // source-over blending onto existing pixel
    d[i] = Math.round(c.r * a + d[i] * (1 - a));
    d[i + 1] = Math.round(c.g * a + d[i + 1] * (1 - a));
    d[i + 2] = Math.round(c.b * a + d[i + 2] * (1 - a));
    d[i + 3] = 255;
  }
  fillRect(x: number, y: number, w: number, h: number, c: RGBA) {
    const x0 = this.sx(x), y0 = this.sx(y), x1 = this.sx(x + w), y1 = this.sy(y + h);
    for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) this.set(px, py, c);
  }
  private sy(y: number) { return Math.round(y * SS); }
  fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGBA) {
    const x0 = this.sx(cx - rx), x1 = this.sx(cx + rx);
    const y0 = this.sy(cy - ry), y1 = this.sy(cy + ry);
    const cxp = cx * SS, cyp = cy * SS, rxp = rx * SS, ryp = ry * SS;
    for (let py = y0; py <= y1; py++) {
      const dy = (py + 0.5 - cyp) / ryp;
      const dx = Math.sqrt(Math.max(0, 1 - dy * dy));
      const xa = Math.round(cxp - dx * rxp), xb = Math.round(cxp + dx * rxp);
      for (let px = xa; px <= xb; px++) this.set(px, py, c);
    }
  }
  fillCircle(cx: number, cy: number, r: number, c: RGBA) {
    this.fillEllipse(cx, cy, r, r, c);
  }
  // Scanline polygon fill (points in 1024 space).
  fillPolygon(pts: [number, number][], c: RGBA) {
    const P = pts.map(([x, y]) => [x * SS, y * SS] as [number, number]);
    let minY = Infinity, maxY = -Infinity;
    for (const [, y] of P) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    for (let py = Math.floor(minY); py <= Math.ceil(maxY); py++) {
      const xs: number[] = [];
      for (let i = 0; i < P.length; i++) {
        const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length];
        if ((y1 <= py + 0.5 && y2 > py + 0.5) || (y2 <= py + 0.5 && y1 > py + 0.5)) {
          xs.push(x1 + ((py + 0.5 - y1) / (y2 - y1)) * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let px = Math.round(xs[k]); px <= Math.round(xs[k + 1]); px++) this.set(px, py, c);
      }
    }
  }
  // Quadratic bezier sampled into a polygon (filled).
  fillBezier(p0: [number, number], p1: [number, number], p2: [number, number], width: number, c: RGBA) {
    const left: [number, number][] = [], right: [number, number][] = [];
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const t = i / N, u = 1 - t;
      const x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0];
      const y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
      const dx = 2 * u * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
      const dy = 2 * u * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * width / 2, ny = (dx / len) * width / 2;
      left.push([x + nx, y + ny]);
      right.push([x - nx, y - ny]);
    }
    this.fillPolygon([...left, ...right.reverse()], c);
    this.fillCircle(p0[0], p0[1], width / 2, c);
    this.fillCircle(p2[0], p2[1], width / 2, c);
  }
  // Straight thick line with round caps.
  line(x1: number, y1: number, x2: number, y2: number, width: number, c: RGBA) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * width / 2, ny = (dx / len) * width / 2;
    this.fillPolygon([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], c);
    this.fillCircle(x1, y1, width / 2, c);
    this.fillCircle(x2, y2, width / 2, c);
  }
  // Vertical linear gradient fill of a rect.
  vgrad(x: number, y: number, w: number, h: number, top: RGBA, bot: RGBA) {
    const y0 = this.sy(y), y1 = this.sy(y + h);
    for (let py = y0; py < y1; py++) {
      const t = (py - y0) / Math.max(1, y1 - y0);
      const c = rgba(
        top.r + (bot.r - top.r) * t,
        top.g + (bot.g - top.g) * t,
        top.b + (bot.b - top.b) * t,
        1,
      );
      for (let px = this.sx(x); px < this.sx(x + w); px++) this.set(px, py, c);
    }
  }
  // Downsample SSxSS buffer to SIZE x SIZE RGBA.
  downsample(): Buffer {
    const out = Buffer.alloc(SIZE * SIZE * 4);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let r = 0, g = 0, b = 0;
        for (let dy = 0; dy < SS; dy++) {
          for (let dx = 0; dx < SS; dx++) {
            const i = (((y * SS + dy) * W) + (x * SS + dx)) * 4;
            r += this.buf[i]; g += this.buf[i + 1]; b += this.buf[i + 2];
          }
        }
        const n = SS * SS, o = (y * SIZE + x) * 4;
        out[o] = Math.round(r / n); out[o + 1] = Math.round(g / n);
        out[o + 2] = Math.round(b / n); out[o + 3] = 255;
      }
    }
    return out;
  }
}

// ---- PNG encoding (pure stdlib) ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(rgbaBuf: Buffer, w: number, h: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgbaBuf.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

// ---- Palette ----
const FUR = rgba(245, 166, 35);      // orange tabby
const FUR_DARK = rgba(224, 138, 20);
const FUR_LIGHT = rgba(252, 196, 90);
const CREAM = rgba(255, 243, 220);   // chest / muzzle
const PINK = rgba(255, 150, 170);    // inner ear, nose
const PINK_SOFT = rgba(255, 182, 193);
const EYE = rgba(217, 123, 41);      // amber iris
const DARK = rgba(74, 48, 28);       // outlines, pupils
const WHITE = rgba(255, 255, 255);
const BLUSH = rgba(255, 140, 140, 0.45);

// ---- Scene (v1): sitting kitten in a sunbeam ----
function draw(cv: Canvas) {
  // Warm wall + sunbeam
  cv.vgrad(0, 0, SIZE, SIZE, rgba(255, 232, 200), rgba(255, 214, 160));
  // diagonal sunbeam
  cv.fillPolygon([[120, 0], [430, 0], [700, SIZE], [380, SIZE]], rgba(255, 246, 214, 0.55));
  cv.fillPolygon([[520, 0], [640, 0], [900, SIZE], [780, SIZE]], rgba(255, 246, 214, 0.35));
  // dust motes drifting in the sunbeam
  cv.fillCircle(300, 220, 7, rgba(255, 255, 255, 0.7));
  cv.fillCircle(360, 330, 5, rgba(255, 255, 255, 0.6));
  cv.fillCircle(260, 430, 6, rgba(255, 255, 255, 0.55));
  cv.fillCircle(420, 150, 5, rgba(255, 255, 255, 0.6));
  cv.fillCircle(620, 260, 6, rgba(255, 255, 255, 0.5));
  // floor
  cv.fillRect(0, 800, SIZE, 224, rgba(232, 185, 138));
  cv.fillRect(0, 800, SIZE, 10, rgba(214, 164, 112));
  // soft ground shadow
  cv.fillEllipse(512, 880, 330, 52, rgba(120, 70, 30, 0.25));

  // Tail curling up on the floor to the right (drawn first, behind body)
  cv.fillBezier([720, 870], [905, 925], [880, 745], 62, FUR_DARK);
  cv.fillBezier([720, 870], [905, 925], [880, 745], 44, FUR);
  cv.fillEllipse(880, 740, 32, 32, FUR);
  cv.fillEllipse(880, 740, 20, 20, FUR_LIGHT);

  // Woven basket, back rim (behind the cat)
  cv.fillEllipse(512, 800, 300, 46, rgba(160, 104, 52));
  cv.fillEllipse(512, 796, 288, 40, rgba(201, 143, 78));

  // Body (sitting)
  cv.fillEllipse(512, 730, 235, 215, FUR);
  // chest / belly patch
  cv.fillEllipse(512, 770, 150, 150, CREAM);
  // tabby stripes on the orange fur only (short, angled, clear of the belly)
  cv.line(318, 640, 388, 668, 15, FUR_DARK);
  cv.line(706, 640, 636, 668, 15, FUR_DARK);
  cv.line(316, 700, 384, 722, 15, FUR_DARK);
  cv.line(708, 700, 640, 722, 15, FUR_DARK);

  // Basket front panel (over the body's lower part)
  cv.fillPolygon([[232, 820], [792, 820], [760, 960], [264, 960]], rgba(201, 143, 78));
  cv.fillPolygon([[232, 820], [792, 820], [786, 852], [238, 852]], rgba(178, 122, 62));
  // weave lines on the panel
  cv.line(250, 880, 774, 880, 8, rgba(160, 104, 52, 0.8));
  cv.line(262, 922, 762, 922, 8, rgba(160, 104, 52, 0.8));
  cv.line(340, 852, 330, 960, 7, rgba(160, 104, 52, 0.6));
  cv.line(512, 852, 512, 960, 7, rgba(160, 104, 52, 0.6));
  cv.line(684, 852, 694, 960, 7, rgba(160, 104, 52, 0.6));
  // rim highlight
  cv.line(232, 820, 792, 820, 10, rgba(224, 170, 100));

  // Front paws resting on the basket rim
  cv.fillEllipse(430, 848, 62, 42, FUR);
  cv.fillEllipse(594, 848, 62, 42, FUR);
  cv.fillEllipse(430, 854, 46, 26, CREAM);
  cv.fillEllipse(594, 854, 46, 26, CREAM);
  cv.line(430, 838, 430, 862, 5, rgba(200, 120, 60, 0.7));
  cv.line(594, 838, 594, 862, 5, rgba(200, 120, 60, 0.7));

  // Yarn ball on the floor, left, with a loose thread to the paw
  cv.fillBezier([250, 900], [330, 880], [400, 856], 7, rgba(214, 90, 110));
  cv.fillCircle(232, 906, 56, rgba(226, 110, 130));
  cv.fillCircle(232, 906, 56, rgba(255, 255, 255, 0.0));
  cv.fillBezier([196, 872], [232, 906], [268, 940], 6, rgba(190, 70, 95, 0.9));
  cv.fillBezier([180, 906], [232, 906], [284, 906], 6, rgba(190, 70, 95, 0.9));
  cv.fillBezier([196, 940], [232, 906], [268, 872], 6, rgba(190, 70, 95, 0.9));
  cv.fillCircle(232, 906, 14, rgba(255, 190, 200, 0.9));

  // Ears (behind head)
  cv.fillPolygon([[350, 380], [400, 210], [480, 330]], FUR_DARK);
  cv.fillPolygon([[674, 380], [624, 210], [544, 330]], FUR_DARK);
  cv.fillPolygon([[372, 356], [406, 248], [458, 322]], PINK);
  cv.fillPolygon([[652, 356], [618, 248], [566, 322]], PINK);

  // Head
  cv.fillCircle(512, 470, 205, FUR);
  // little head tuft between the ears
  cv.fillPolygon([[492, 272], [504, 238], [516, 272]], FUR_DARK);
  cv.fillPolygon([[512, 272], [528, 240], [540, 274]], FUR);
  // Butterfly perched on the head, right of centre
  const BW = rgba(168, 184, 240); // periwinkle wings
  const BW_D = rgba(120, 138, 210);
  cv.fillEllipse(556, 232, 26, 34, BW_D);
  cv.fillEllipse(600, 232, 26, 34, BW_D);
  cv.fillEllipse(556, 234, 21, 28, BW);
  cv.fillEllipse(600, 234, 21, 28, BW);
  cv.fillEllipse(562, 262, 14, 18, BW_D);
  cv.fillEllipse(594, 262, 14, 18, BW_D);
  cv.fillEllipse(562, 262, 10, 13, rgba(196, 208, 248));
  cv.fillEllipse(594, 262, 10, 13, rgba(196, 208, 248));
  cv.fillEllipse(578, 248, 7, 22, DARK);
  cv.fillBezier([576, 228], [566, 210], [558, 204], 3, DARK);
  cv.fillBezier([580, 228], [590, 210], [598, 204], 3, DARK);
  cv.fillCircle(558, 203, 4, DARK);
  cv.fillCircle(598, 203, 4, DARK);
  // cheek fluff
  cv.fillEllipse(340, 540, 70, 55, FUR_LIGHT);
  cv.fillEllipse(684, 540, 70, 55, FUR_LIGHT);
  // forehead stripes
  cv.line(470, 280, 462, 330, 14, FUR_DARK);
  cv.line(512, 272, 512, 326, 14, FUR_DARK);
  cv.line(554, 280, 562, 330, 14, FUR_DARK);

  // Eyes: big, round, amber with highlights
  for (const ex of [428, 596]) {
    cv.fillEllipse(ex, 450, 52, 60, WHITE);
    cv.fillEllipse(ex, 452, 40, 48, EYE);
    cv.fillEllipse(ex, 452, 22, 30, DARK);
    cv.fillCircle(ex - 12, 432, 12, WHITE);
    cv.fillCircle(ex + 12, 468, 6, WHITE);
  }
  // Blush
  cv.fillEllipse(360, 540, 34, 20, BLUSH);
  cv.fillEllipse(664, 540, 34, 20, BLUSH);

  // Muzzle + nose + mouth
  cv.fillEllipse(512, 560, 62, 42, CREAM);
  cv.fillPolygon([[492, 540], [532, 540], [512, 566]], PINK);
  cv.line(512, 566, 512, 584, 5, DARK);
  cv.fillBezier([512, 584], [488, 600], [470, 588], 5, DARK);
  cv.fillBezier([512, 584], [536, 600], [554, 588], 5, DARK);

  // Whiskers
  for (const s of [-1, 1]) {
    cv.line(512 + s * 90, 552, 512 + s * 210, 530, 4, rgba(255, 255, 255, 0.85));
    cv.line(512 + s * 90, 566, 512 + s * 212, 566, 4, rgba(255, 255, 255, 0.85));
    cv.line(512 + s * 90, 580, 512 + s * 210, 602, 4, rgba(255, 255, 255, 0.85));
  }
}

function main() {
  const cv = new Canvas();
  draw(cv);
  const png = encodePNG(cv.downsample(), SIZE, SIZE);
  const dir = OUT.slice(0, OUT.lastIndexOf("/")) || ".";
  mkdirSync(dir, { recursive: true });
  writeFileSync(OUT, png);
  const gate = png.length <= 1048576 ? "OK" : "OVER 1MiB";
  console.log(`wrote ${OUT} (${png.length} bytes, ${gate})`);
}
main();
