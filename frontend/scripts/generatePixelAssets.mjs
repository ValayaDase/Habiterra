import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve(process.cwd(), 'public/assets/world');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'terrain'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'roads'), { recursive: true });

// Minimal pure-Node RGBA PNG encoder
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function writePng(filePath, width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const png = Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
}

function hexToRgba(hex, alpha = 255) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b, alpha];
}

class PixelCanvas {
  constructor(width, height) {
    this.w = width;
    this.h = height;
    this.buf = Buffer.alloc(width * height * 4, 0);
  }

  px(x, y, hex, alpha = 255) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const [r, g, b, a] = typeof hex === 'string' ? hexToRgba(hex, alpha) : hex;
    const idx = (iy * this.w + ix) * 4;
    if (a === 255) {
      this.buf[idx] = r;
      this.buf[idx + 1] = g;
      this.buf[idx + 2] = b;
      this.buf[idx + 3] = 255;
    } else if (a > 0) {
      const sa = a / 255;
      const da = this.buf[idx + 3] / 255;
      const outA = sa + da * (1 - sa);
      this.buf[idx] = Math.round((r * sa + this.buf[idx] * da * (1 - sa)) / Math.max(0.001, outA));
      this.buf[idx + 1] = Math.round((g * sa + this.buf[idx + 1] * da * (1 - sa)) / Math.max(0.001, outA));
      this.buf[idx + 2] = Math.round((b * sa + this.buf[idx + 2] * da * (1 - sa)) / Math.max(0.001, outA));
      this.buf[idx + 3] = Math.round(outA * 255);
    }
  }

  rect(x, y, w, h, hex, alpha = 255) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.px(x + dx, y + dy, hex, alpha);
      }
    }
  }

  boxOutline(x, y, w, h, fillHex, outlineHex = '#38281E') {
    this.rect(x, y, w, h, outlineHex);
    this.rect(x + 1, y + 1, w - 2, h - 2, fillHex);
  }

  ellipse(cx, cy, rx, ry, hex, alpha = 255) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1) {
          this.px(x, y, hex, alpha);
        }
      }
    }
  }

  outlinePixels(outlineHex = '#332319') {
    const copy = Buffer.from(this.buf);
    const isOpaque = (x, y) => {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
      return copy[(y * this.w + x) * 4 + 3] > 180;
    };
    const [or, og, ob] = hexToRgba(outlineHex);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const idx = (y * this.w + x) * 4;
        if (copy[idx + 3] === 0) {
          if (isOpaque(x - 1, y) || isOpaque(x + 1, y) || isOpaque(x, y - 1) || isOpaque(x, y + 1)) {
            this.buf[idx] = or;
            this.buf[idx + 1] = og;
            this.buf[idx + 2] = ob;
            this.buf[idx + 3] = 255;
          }
        }
      }
    }
  }

  save(relPath) {
    writePng(path.join(OUT_DIR, relPath), this.w, this.h, this.buf);
  }
}

// Cohesive cozy village pixel-art palette
const PAL = {
  outline: '#36261B',
  shadow: [26, 46, 28, 85],
  grassBase: '#6FA94B',
  grassMid: '#7DB856',
  grassLight: '#92CA68',
  grassDark: '#598D3B',
  pathLight: '#E9CA88',
  pathMid: '#D9B166',
  pathDark: '#B88D48',
  pathRim: '#8E6B38',
  waterDeep: '#4B8EA8',
  waterMid: '#63A8BF',
  waterLight: '#92CBD6',
  waterFoam: '#E4F4F5',
  woodDark: '#6A442B',
  woodMid: '#8F5E3C',
  woodLight: '#B78254',
  creamWall: '#F7EFE0',
  creamShade: '#E0D0B8',
  stoneLight: '#D8CFC4',
  stoneMid: '#B5AAA0',
  stoneDark: '#877B72',
  roofRed: '#B84A39',
  roofRedHi: '#D4624E',
  roofRedLo: '#8D3528',
  roofBlue: '#486588',
  roofBlueHi: '#6283AA',
  roofBlueLo: '#334966',
  roofGreen: '#2E604A',
  roofGreenHi: '#427C62',
  roofGreenLo: '#1F4434',
  roofCedar: '#9D6238',
  roofCedarHi: '#BB7A4B',
  roofCedarLo: '#774725',
  windowGlow: '#FBE5A2',
  windowFrame: '#573B27',
  pink: '#E99CA6',
  pinkHi: '#F6C6CC',
  pinkLo: '#C67480',
  leafDark: '#2A5C39',
  leafMid: '#43844E',
  leafHi: '#6BB065',
  pineDark: '#1E4633',
  pineMid: '#2E6648',
  pineHi: '#4B8C62',
};

function drawRoof(c, x, y, w, h, hi, mid, lo, pitched = true) {
  for (let row = 0; row < h; row++) {
    const inset = pitched ? Math.max(0, Math.floor(((h - 1 - row) * 0.45))) : 0;
    const rx = x + inset;
    const rw = Math.max(4, w - inset * 2);
    for (let col = 0; col < rw; col++) {
      const shingle = (row % 3 === 0) || ((row + col) % 4 === 0);
      const color = row < 3 ? hi : row >= h - 3 ? lo : shingle ? lo : mid;
      c.px(rx + col, y + row, color);
    }
  }
  // Eave highlight
  c.rect(x, y + h - 2, w, 2, lo);
}

function drawWindow(c, x, y, w = 6, h = 7, shutterColor = PAL.woodMid) {
  c.rect(x - 1, y, 1, h, shutterColor);
  c.rect(x + w, y, 1, h, shutterColor);
  c.boxOutline(x, y, w, h, PAL.windowGlow, PAL.windowFrame);
  c.rect(x + Math.floor(w / 2), y + 1, 1, h - 2, PAL.windowFrame);
  c.rect(x + 1, y + Math.floor(h / 2), w - 2, 1, PAL.windowFrame);
  // Flowerbox
  c.rect(x - 1, y + h, w + 2, 2, PAL.woodDark);
  c.px(x, y + h - 1, PAL.pink);
  c.px(x + 2, y + h - 1, PAL.leafHi);
  c.px(x + 4, y + h - 1, PAL.pinkHi);
}

function drawDoor(c, x, y, w = 8, h = 12) {
  c.boxOutline(x, y, w, h, PAL.woodMid, PAL.woodDark);
  c.rect(x + 2, y + 2, w - 4, h - 4, PAL.woodLight);
  c.px(x + w - 3, y + Math.floor(h / 2), PAL.windowGlow);
}

// 1. TERRAIN TILES (32x32) - Organic Stardew-style meadow without diagonal striping
function hash2d(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) % 100;
}

function genTerrain() {
  for (let v = 0; v < 4; v++) {
    const c = new PixelCanvas(32, 32);
    c.rect(0, 0, 32, 32, PAL.grassBase);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const n = hash2d(x, y, v + 1);
        if (n < 18) c.px(x, y, PAL.grassMid);
        else if (n >= 18 && n < 24) c.px(x, y, PAL.grassLight);
        else if (n >= 94) c.px(x, y, PAL.grassDark);
      }
    }
    // Soft clover / grass blade tufts
    const tufts =
      v === 0
        ? [[6, 9], [21, 20]]
        : v === 1
        ? [[13, 11], [25, 24]]
        : [[8, 22], [20, 7]];
    for (const [tx, ty] of tufts) {
      c.px(tx, ty, PAL.grassDark);
      c.px(tx + 1, ty - 1, PAL.grassLight);
      c.px(tx + 2, ty, PAL.grassDark);
    }
    if (v === 3) {
      for (const [fx, fy, col] of [
        [8, 10, PAL.pinkHi],
        [22, 15, '#FFF8D6'],
        [14, 24, PAL.pink],
      ]) {
        c.px(fx, fy + 1, PAL.leafDark);
        c.px(fx, fy, col);
        c.px(fx + 1, fy, col);
      }
    }
    c.save(`terrain/${v === 3 ? 'grass-flowers' : `grass-${v}`}.png`);
  }

  // Water tile
  const w = new PixelCanvas(32, 32);
  w.rect(0, 0, 32, 32, PAL.waterMid);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      if ((x + y * 3) % 11 === 0) w.px(x, y, PAL.waterDeep);
    }
  }
  w.rect(5, 9, 8, 2, PAL.waterLight);
  w.rect(17, 21, 9, 2, PAL.waterLight);
  w.rect(8, 10, 3, 1, PAL.waterFoam);
  w.save('terrain/water-0.png');

  // Cliff tile
  const cl = new PixelCanvas(32, 32);
  cl.rect(0, 0, 32, 32, PAL.stoneMid);
  cl.rect(0, 0, 32, 8, PAL.grassDark);
  cl.rect(0, 8, 32, 4, PAL.stoneLight);
  cl.rect(0, 22, 32, 10, PAL.stoneDark);
  for (let x = 2; x < 30; x += 7) {
    cl.rect(x, 14, 5, 5, PAL.stoneDark);
    cl.rect(x + 1, 15, 3, 3, PAL.stoneLight);
  }
  cl.save('terrain/cliff-0.png');
}

// 2. AUTO-TILED WARM SANDY-COBBLE ROADS (16 bitmask variants: N=1, E=2, S=4, W=8)
function genRoads() {
  for (let mask = 0; mask < 16; mask++) {
    const n = (mask & 1) !== 0;
    const e = (mask & 2) !== 0;
    const s = (mask & 4) !== 0;
    const w = (mask & 8) !== 0;

    const c = new PixelCanvas(32, 32);
    // Outer soft dirt rim
    c.rect(5, 5, 22, 22, PAL.pathRim);
    if (n) c.rect(5, 0, 22, 9, PAL.pathRim);
    if (s) c.rect(5, 23, 22, 9, PAL.pathRim);
    if (w) c.rect(0, 5, 9, 22, PAL.pathRim);
    if (e) c.rect(23, 5, 9, 22, PAL.pathRim);

    // Mid warm sandy path
    c.rect(7, 7, 18, 18, PAL.pathDark);
    if (n) c.rect(7, 0, 18, 10, PAL.pathDark);
    if (s) c.rect(7, 22, 18, 10, PAL.pathDark);
    if (w) c.rect(0, 7, 10, 18, PAL.pathDark);
    if (e) c.rect(22, 7, 10, 18, PAL.pathDark);

    // Bright center cobble/sand bed
    c.rect(9, 9, 14, 14, PAL.pathMid);
    if (n) c.rect(9, 0, 14, 12, PAL.pathMid);
    if (s) c.rect(9, 20, 14, 12, PAL.pathMid);
    if (w) c.rect(0, 9, 12, 14, PAL.pathMid);
    if (e) c.rect(20, 9, 12, 14, PAL.pathMid);

    // Subtle stone/sand texture speckles
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const idx = (y * 32 + x) * 4;
        if (c.buf[idx + 3] > 0) {
          if ((x * 13 + y * 7) % 17 === 0) c.px(x, y, PAL.pathLight);
          if ((x * 5 + y * 19) % 23 === 0) c.px(x, y, PAL.pathDark);
        }
      }
    }
    c.save(`roads/road-${mask}.png`);
  }
  // Preview icon for marketplace/inventory
  fs.copyFileSync(
    path.join(OUT_DIR, 'roads/road-10.png'),
    path.join(OUT_DIR, 'city-road.png')
  );
}

// 3. DETAILED PIXEL BUILDINGS
function genBuildings() {
  // City Center Town Hall (64x72, 2x2 footprint anchored bottom-center)
  {
    const c = new PixelCanvas(64, 72);
    c.ellipse(32, 65, 28, 5, PAL.shadow);
    // Stone plaza steps
    c.boxOutline(4, 52, 56, 14, PAL.stoneLight, PAL.stoneDark);
    c.rect(8, 55, 48, 8, PAL.creamShade);
    // Main facade
    c.boxOutline(8, 30, 48, 28, PAL.creamWall, PAL.outline);
    c.rect(8, 48, 48, 4, PAL.woodMid);
    // Pitched warm cedar/terracotta roof
    drawRoof(c, 5, 16, 54, 18, PAL.roofRedHi, PAL.roofRed, PAL.roofRedLo, true);
    // Clock cupola tower
    c.boxOutline(24, 4, 16, 16, PAL.creamWall, PAL.outline);
    drawRoof(c, 22, 0, 20, 7, PAL.roofGreenHi, PAL.roofGreen, PAL.roofGreenLo, true);
    c.boxOutline(28, 8, 8, 8, PAL.windowGlow, PAL.woodDark);
    // Windows & arched entrance
    drawWindow(c, 13, 35, 7, 8, PAL.roofGreen);
    drawWindow(c, 44, 35, 7, 8, PAL.roofGreen);
    drawDoor(c, 27, 42, 10, 15);
    c.outlinePixels();
    c.save('city-center.png');
  }

  // Small House (64x68)
  {
    const c = new PixelCanvas(64, 68);
    c.ellipse(32, 61, 25, 5, PAL.shadow);
    // Chimney
    c.boxOutline(42, 6, 8, 16, PAL.stoneMid, PAL.stoneDark);
    // Main cottage body
    c.boxOutline(10, 32, 44, 28, PAL.creamWall, PAL.outline);
    // Timber beams
    c.rect(11, 32, 42, 3, PAL.woodMid);
    c.rect(11, 46, 4, 13, PAL.woodMid);
    c.rect(49, 46, 4, 13, PAL.woodMid);
    drawRoof(c, 7, 14, 50, 20, PAL.roofCedarHi, PAL.roofCedar, PAL.roofCedarLo, true);
    drawWindow(c, 15, 38, 7, 7, PAL.roofGreen);
    drawWindow(c, 42, 38, 7, 7, PAL.roofGreen);
    drawDoor(c, 28, 44, 8, 15);
    c.rect(28, 60, 8, 4, PAL.pathMid);
    c.outlinePixels();
    c.save('small-house.png');
  }

  // Medium House (64x70)
  {
    const c = new PixelCanvas(64, 70);
    c.ellipse(32, 63, 27, 5, PAL.shadow);
    c.boxOutline(8, 30, 48, 32, '#F3E9D8', PAL.outline);
    drawRoof(c, 5, 12, 54, 20, PAL.roofBlueHi, PAL.roofBlue, PAL.roofBlueLo, true);
    // Front dormer gable
    c.boxOutline(23, 18, 18, 15, PAL.creamWall, PAL.outline);
    drawRoof(c, 21, 11, 22, 9, PAL.roofBlueHi, PAL.roofBlue, PAL.roofBlueLo, true);
    drawWindow(c, 28, 22, 8, 7, PAL.roofBlueLo);
    drawWindow(c, 13, 38, 7, 8, PAL.roofBlue);
    drawWindow(c, 44, 38, 7, 8, PAL.roofBlue);
    drawDoor(c, 27, 45, 10, 16);
    c.outlinePixels();
    c.save('medium-house.png');
  }

  // Apartment Block (96x76, 3x2)
  {
    const c = new PixelCanvas(96, 76);
    c.ellipse(48, 69, 42, 5, PAL.shadow);
    c.boxOutline(8, 22, 80, 46, '#EEDFC9', PAL.outline);
    drawRoof(c, 5, 8, 86, 16, PAL.roofRedHi, PAL.roofRed, PAL.roofRedLo, true);
    for (const wx of [15, 31, 57, 73]) {
      drawWindow(c, wx, 28, 8, 8, PAL.woodDark);
      drawWindow(c, wx, 44, 8, 8, PAL.woodDark);
    }
    drawDoor(c, 42, 48, 12, 19);
    c.outlinePixels();
    c.save('apartment-block.png');
  }

  // Corner Shop / Bakery (64x68)
  {
    const c = new PixelCanvas(64, 68);
    c.ellipse(32, 61, 26, 5, PAL.shadow);
    c.boxOutline(8, 30, 48, 30, PAL.creamWall, PAL.outline);
    drawRoof(c, 6, 14, 52, 18, PAL.roofGreenHi, PAL.roofGreen, PAL.roofGreenLo, true);
    // Striped market awning
    for (let i = 0; i < 8; i++) {
      c.rect(10 + i * 5, 33, 5, 7, i % 2 === 0 ? PAL.pink : PAL.roofGreen);
      c.rect(10 + i * 5, 40, 5, 2, PAL.pinkLo);
    }
    // Display window & crates
    c.boxOutline(13, 44, 16, 11, PAL.windowGlow, PAL.woodDark);
    drawDoor(c, 37, 44, 11, 15);
    c.boxOutline(14, 56, 8, 6, PAL.woodLight, PAL.woodDark);
    c.px(16, 57, PAL.roofRedHi);
    c.px(19, 57, PAL.pathLight);
    c.outlinePixels();
    c.save('corner-shop.png');
  }

  // Neighborhood Market Stalls (64x64)
  {
    const c = new PixelCanvas(64, 64);
    c.ellipse(32, 57, 26, 5, PAL.shadow);
    c.boxOutline(6, 12, 52, 46, PAL.pathMid, PAL.pathRim);
    // Two canopy stalls
    c.boxOutline(10, 14, 20, 18, PAL.woodLight, PAL.woodDark);
    for (let i = 0; i < 4; i++) c.rect(10 + i * 5, 14, 5, 8, i % 2 === 0 ? PAL.roofBlueHi : PAL.creamWall);
    c.boxOutline(34, 14, 20, 18, PAL.woodLight, PAL.woodDark);
    for (let i = 0; i < 4; i++) c.rect(34 + i * 5, 14, 5, 8, i % 2 === 0 ? PAL.pink : PAL.creamWall);
    // Produce crates
    c.boxOutline(12, 36, 14, 12, PAL.woodMid, PAL.woodDark);
    c.rect(14, 38, 4, 4, PAL.roofRedHi);
    c.rect(20, 38, 4, 4, PAL.leafHi);
    c.boxOutline(36, 36, 14, 12, PAL.woodMid, PAL.woodDark);
    c.rect(38, 38, 4, 4, PAL.pathLight);
    c.rect(44, 38, 4, 4, PAL.pink);
    c.outlinePixels();
    c.save('neighborhood-market.png');
  }

  // Grocery Store (96x74, 3x2)
  {
    const c = new PixelCanvas(96, 74);
    c.ellipse(48, 67, 42, 5, PAL.shadow);
    c.boxOutline(8, 24, 80, 42, PAL.creamWall, PAL.outline);
    drawRoof(c, 5, 10, 86, 16, PAL.roofGreenHi, PAL.roofGreen, PAL.roofGreenLo, true);
    c.boxOutline(28, 16, 40, 8, PAL.woodLight, PAL.woodDark);
    for (let i = 0; i < 12; i++) {
      c.rect(12 + i * 6, 28, 6, 6, i % 2 === 0 ? PAL.roofGreen : PAL.creamWall);
    }
    c.boxOutline(14, 38, 22, 16, PAL.windowGlow, PAL.woodDark);
    drawDoor(c, 42, 42, 12, 23);
    c.boxOutline(60, 38, 22, 16, PAL.windowGlow, PAL.woodDark);
    c.outlinePixels();
    c.save('grocery-store.png');
  }

  // Library (64x72)
  {
    const c = new PixelCanvas(64, 72);
    c.ellipse(32, 65, 27, 5, PAL.shadow);
    c.boxOutline(8, 26, 48, 38, PAL.creamWall, PAL.outline);
    drawRoof(c, 5, 10, 54, 18, PAL.roofBlueHi, PAL.roofBlue, PAL.roofBlueLo, true);
    c.boxOutline(25, 3, 14, 9, PAL.creamWall, PAL.outline);
    c.rect(28, 5, 8, 5, PAL.pinkHi);
    c.boxOutline(13, 32, 8, 20, PAL.windowGlow, PAL.roofBlueLo);
    c.boxOutline(43, 32, 8, 20, PAL.windowGlow, PAL.roofBlueLo);
    drawDoor(c, 26, 43, 12, 20);
    c.outlinePixels();
    c.save('library.png');
  }

  // Learning Center (64x68)
  {
    const c = new PixelCanvas(64, 68);
    c.ellipse(32, 61, 26, 5, PAL.shadow);
    c.boxOutline(8, 28, 48, 32, '#F5EBDC', PAL.outline);
    drawRoof(c, 6, 12, 52, 18, PAL.roofCedarHi, PAL.roofCedar, PAL.roofCedarLo, true);
    c.boxOutline(14, 34, 36, 12, PAL.waterLight, PAL.woodDark);
    drawDoor(c, 27, 46, 10, 14);
    c.outlinePixels();
    c.save('learning-center.png');
  }

  // School (96x76, 3x2)
  {
    const c = new PixelCanvas(96, 76);
    c.ellipse(48, 69, 42, 5, PAL.shadow);
    c.boxOutline(8, 24, 80, 44, '#EFDFC8', PAL.outline);
    drawRoof(c, 5, 10, 86, 16, PAL.roofCedarHi, PAL.roofCedar, PAL.roofCedarLo, true);
    c.boxOutline(40, 2, 16, 12, PAL.creamWall, PAL.outline);
    c.rect(44, 5, 8, 6, PAL.windowGlow);
    for (const wx of [14, 28, 60, 74]) {
      drawWindow(c, wx, 32, 8, 12, PAL.roofGreen);
    }
    drawDoor(c, 41, 46, 14, 21);
    c.outlinePixels();
    c.save('school.png');
  }

  // Clinic (64x68)
  {
    const c = new PixelCanvas(64, 68);
    c.ellipse(32, 61, 26, 5, PAL.shadow);
    c.boxOutline(8, 28, 48, 32, '#FFFDF9', PAL.outline);
    drawRoof(c, 6, 12, 52, 18, PAL.leafHi, PAL.roofGreen, PAL.roofGreenLo, true);
    // Medical emblem
    c.rect(29, 15, 6, 12, PAL.pink);
    c.rect(26, 18, 12, 6, PAL.pink);
    drawWindow(c, 13, 36, 8, 9, PAL.leafMid);
    drawWindow(c, 43, 36, 8, 9, PAL.leafMid);
    drawDoor(c, 27, 44, 10, 15);
    c.outlinePixels();
    c.save('clinic.png');
  }

  // Hospital (96x76, 3x2)
  {
    const c = new PixelCanvas(96, 76);
    c.ellipse(48, 69, 43, 5, PAL.shadow);
    c.boxOutline(6, 20, 84, 48, '#FFFDF9', PAL.outline);
    drawRoof(c, 5, 10, 86, 12, PAL.roofGreenHi, PAL.roofGreen, PAL.roofGreenLo, false);
    c.rect(45, 14, 6, 14, PAL.roofRedHi);
    c.rect(41, 18, 14, 6, PAL.roofRedHi);
    for (const wx of [12, 25, 63, 76]) {
      drawWindow(c, wx, 28, 8, 9, PAL.leafMid);
      drawWindow(c, wx, 44, 8, 9, PAL.leafMid);
    }
    drawDoor(c, 40, 48, 16, 19);
    c.outlinePixels();
    c.save('hospital.png');
  }

  // Workshop (64x68)
  {
    const c = new PixelCanvas(64, 68);
    c.ellipse(32, 61, 26, 5, PAL.shadow);
    c.boxOutline(8, 28, 48, 32, PAL.woodLight, PAL.outline);
    drawRoof(c, 5, 12, 54, 18, PAL.stoneLight, PAL.stoneMid, PAL.stoneDark, true);
    c.boxOutline(14, 38, 18, 20, PAL.woodDark, PAL.outline);
    drawWindow(c, 39, 36, 10, 9, PAL.woodDark);
    c.outlinePixels();
    c.save('workshop.png');
  }

  // Community Center (64x70)
  {
    const c = new PixelCanvas(64, 70);
    c.ellipse(32, 63, 27, 5, PAL.shadow);
    c.boxOutline(8, 28, 48, 34, PAL.creamWall, PAL.outline);
    drawRoof(c, 5, 12, 54, 18, PAL.pinkHi, PAL.pink, PAL.pinkLo, true);
    drawWindow(c, 13, 36, 9, 10, PAL.roofGreen);
    drawWindow(c, 42, 36, 9, 10, PAL.roofGreen);
    drawDoor(c, 26, 44, 12, 17);
    c.outlinePixels();
    c.save('community-center.png');
  }
}

// 4. NATURE, INFRASTRUCTURE & DECORATIONS
function genNatureInfraDecor() {
  // Oak Tree (32x44, 1x1 bottom-center)
  {
    const c = new PixelCanvas(32, 44);
    c.ellipse(16, 40, 10, 3, PAL.shadow);
    c.boxOutline(13, 25, 6, 14, PAL.woodMid, PAL.woodDark);
    c.ellipse(16, 18, 12, 11, PAL.leafDark);
    c.ellipse(14, 16, 10, 9, PAL.leafMid);
    c.ellipse(13, 13, 6, 5, PAL.leafHi);
    c.outlinePixels();
    c.save('small-tree.png');
  }

  // Pine Tree (32x46, 1x1)
  {
    const c = new PixelCanvas(32, 46);
    c.ellipse(16, 42, 9, 3, PAL.shadow);
    c.boxOutline(13, 31, 6, 11, PAL.woodDark, PAL.outline);
    for (let tier = 0; tier < 3; tier++) {
      const y0 = 6 + tier * 8;
      const halfW = 5 + tier * 3;
      for (let r = 0; r < 11; r++) {
        const w = Math.max(2, Math.round((r / 10) * halfW));
        c.rect(16 - w, y0 + r, w * 2, 1, r < 4 ? PAL.pineHi : r < 8 ? PAL.pineMid : PAL.pineDark);
      }
    }
    c.outlinePixels();
    c.save('pine-tree.png');
  }

  // Fruit Tree (32x44, 1x1)
  {
    const c = new PixelCanvas(32, 44);
    c.ellipse(16, 40, 10, 3, PAL.shadow);
    c.boxOutline(13, 25, 6, 14, PAL.woodMid, PAL.woodDark);
    c.ellipse(16, 18, 12, 11, PAL.leafDark);
    c.ellipse(15, 16, 10, 9, PAL.leafMid);
    c.ellipse(13, 12, 6, 5, PAL.leafHi);
    for (const [fx, fy] of [[10, 15], [20, 13], [15, 22], [22, 21]]) {
      c.rect(fx, fy, 3, 3, PAL.roofRedHi);
      c.px(fx, fy, '#FFF5E1');
    }
    c.outlinePixels();
    c.save('fruit-tree.png');
  }

  // Cherry Blossom Tree (32x44, 1x1)
  {
    const c = new PixelCanvas(32, 44);
    c.ellipse(16, 40, 10, 3, PAL.shadow);
    c.boxOutline(13, 25, 6, 14, PAL.woodMid, PAL.woodDark);
    c.ellipse(16, 18, 12, 11, PAL.pinkLo);
    c.ellipse(15, 16, 10, 9, PAL.pink);
    c.ellipse(13, 12, 7, 6, PAL.pinkHi);
    c.px(10, 15, PAL.creamWall);
    c.px(21, 18, PAL.creamWall);
    c.outlinePixels();
    c.save('cherry-tree.png');
  }

  // Flower Garden (32x32)
  {
    const c = new PixelCanvas(32, 32);
    c.boxOutline(3, 5, 26, 22, PAL.woodMid, PAL.woodDark);
    c.rect(5, 7, 22, 18, PAL.leafMid);
    for (const [fx, fy, col] of [
      [8, 10, PAL.pinkHi],
      [15, 10, PAL.windowGlow],
      [22, 10, PAL.pink],
      [10, 18, '#FFFDF9'],
      [18, 17, PAL.pinkHi],
      [23, 20, PAL.windowGlow],
    ]) {
      c.rect(fx, fy, 3, 3, col);
      c.px(fx + 1, fy + 1, PAL.roofCedar);
    }
    c.save('flower-garden.png');
  }

  // Flower Bush (32x32)
  {
    const c = new PixelCanvas(32, 32);
    c.ellipse(16, 25, 10, 4, PAL.shadow);
    c.ellipse(16, 18, 10, 8, PAL.leafDark);
    c.ellipse(15, 16, 8, 6, PAL.leafHi);
    c.rect(10, 14, 3, 3, PAL.pinkHi);
    c.rect(18, 17, 3, 3, PAL.pink);
    c.rect(14, 11, 3, 3, PAL.creamWall);
    c.outlinePixels();
    c.save('flower-bush.png');
  }

  // Rock Cluster (32x32)
  {
    const c = new PixelCanvas(32, 32);
    c.ellipse(16, 24, 11, 4, PAL.shadow);
    c.ellipse(13, 19, 7, 6, PAL.stoneDark);
    c.ellipse(13, 17, 6, 5, PAL.stoneMid);
    c.ellipse(11, 15, 3, 2, PAL.stoneLight);
    c.ellipse(21, 21, 5, 4, PAL.stoneMid);
    c.ellipse(20, 19, 3, 2, PAL.stoneLight);
    c.outlinePixels();
    c.save('rock-cluster.png');
  }

  // City Park (64x64, 2x2)
  {
    const c = new PixelCanvas(64, 64);
    c.rect(2, 2, 60, 60, PAL.leafMid);
    c.rect(26, 2, 12, 60, PAL.pathMid);
    c.rect(2, 26, 60, 12, PAL.pathMid);
    c.ellipse(14, 14, 9, 8, PAL.leafDark);
    c.ellipse(13, 12, 7, 6, PAL.leafHi);
    c.ellipse(50, 50, 9, 8, PAL.leafDark);
    c.ellipse(49, 48, 7, 6, PAL.leafHi);
    c.ellipse(50, 14, 8, 7, PAL.pink);
    c.boxOutline(8, 46, 12, 6, PAL.woodLight, PAL.woodDark);
    c.save('city-park.png');
  }

  // Scenic Lake / Pond matching reference image (64x64, 2x2)
  {
    const c = new PixelCanvas(64, 64);
    c.ellipse(32, 34, 28, 24, PAL.pathDark);
    c.ellipse(32, 34, 25, 21, PAL.waterDeep);
    c.ellipse(31, 33, 22, 18, PAL.waterMid);
    // Mini waterfall at top
    c.rect(26, 6, 12, 14, PAL.waterLight);
    c.rect(28, 6, 8, 12, PAL.waterFoam);
    // Lily pads & blooms
    c.ellipse(20, 38, 4, 3, PAL.leafHi);
    c.ellipse(42, 32, 4, 3, PAL.leafHi);
    c.px(42, 31, PAL.pinkHi);
    c.rect(26, 44, 10, 2, PAL.waterLight);
    c.save('scenic-lake.png');
  }

  // Water Tower (32x46, 1x1)
  {
    const c = new PixelCanvas(32, 46);
    c.ellipse(16, 42, 9, 3, PAL.shadow);
    c.rect(9, 22, 3, 19, PAL.woodDark);
    c.rect(20, 22, 3, 19, PAL.woodDark);
    c.rect(10, 28, 12, 2, PAL.stoneDark);
    c.rect(10, 35, 12, 2, PAL.stoneDark);
    c.boxOutline(7, 9, 18, 14, PAL.creamWall, PAL.outline);
    c.rect(8, 14, 16, 3, PAL.waterMid);
    drawRoof(c, 5, 3, 22, 7, PAL.roofBlueHi, PAL.roofBlue, PAL.roofBlueLo, true);
    c.outlinePixels();
    c.save('water-tower.png');
  }

  // Utility Station / Windmill (64x68, 2x2)
  {
    const c = new PixelCanvas(64, 68);
    c.ellipse(32, 61, 24, 5, PAL.shadow);
    c.boxOutline(18, 26, 28, 34, PAL.creamWall, PAL.outline);
    drawRoof(c, 16, 14, 32, 14, PAL.roofRedHi, PAL.roofRed, PAL.roofRedLo, true);
    drawDoor(c, 27, 46, 10, 13);
    // Windmill blades
    c.rect(30, 8, 4, 28, PAL.woodLight);
    c.rect(18, 20, 28, 4, PAL.woodLight);
    c.boxOutline(29, 19, 6, 6, PAL.woodDark, PAL.outline);
    c.outlinePixels();
    c.save('utility-station.png');
  }

  // Playground (64x64)
  {
    const c = new PixelCanvas(64, 64);
    c.boxOutline(4, 4, 56, 56, PAL.pathLight, PAL.pathRim);
    c.boxOutline(12, 14, 18, 18, PAL.roofRedHi, PAL.woodDark);
    c.rect(16, 32, 8, 12, PAL.pathMid);
    // Swing set
    c.rect(38, 16, 3, 24, PAL.woodDark);
    c.rect(50, 16, 3, 24, PAL.woodDark);
    c.rect(38, 16, 15, 3, PAL.woodMid);
    c.rect(42, 19, 1, 14, PAL.stoneDark);
    c.rect(48, 19, 1, 14, PAL.stoneDark);
    c.rect(41, 33, 8, 3, PAL.pink);
    c.save('playground.png');
  }

  // Public Fountain Plaza (64x64)
  {
    const c = new PixelCanvas(64, 64);
    c.boxOutline(2, 2, 60, 60, PAL.creamShade, PAL.stoneDark);
    c.rect(6, 6, 52, 52, PAL.stoneLight);
    c.ellipse(32, 34, 16, 14, PAL.stoneDark);
    c.ellipse(32, 34, 13, 11, PAL.waterMid);
    c.boxOutline(28, 22, 8, 12, PAL.creamWall, PAL.stoneDark);
    c.rect(29, 16, 6, 6, PAL.waterFoam);
    c.save('public-plaza.png');
  }

  // Wooden Fence (32x32)
  {
    const c = new PixelCanvas(32, 32);
    c.rect(2, 14, 28, 3, PAL.woodLight);
    c.rect(2, 20, 28, 3, PAL.woodMid);
    c.boxOutline(4, 10, 5, 16, PAL.woodMid, PAL.woodDark);
    c.boxOutline(23, 10, 5, 16, PAL.woodMid, PAL.woodDark);
    c.save('wooden-fence.png');
  }

  // Street Lamp (32x42)
  {
    const c = new PixelCanvas(32, 42);
    c.ellipse(16, 38, 6, 2, PAL.shadow);
    c.rect(14, 16, 4, 22, '#2B2B2B');
    c.rect(12, 35, 8, 3, '#2B2B2B');
    c.boxOutline(11, 7, 10, 10, PAL.windowGlow, '#2B2B2B');
    c.rect(10, 5, 12, 3, '#2B2B2B');
    c.save('street-lamp.png');
  }

  // Park Bench (32x32)
  {
    const c = new PixelCanvas(32, 32);
    c.ellipse(16, 26, 11, 3, PAL.shadow);
    c.boxOutline(5, 13, 22, 6, PAL.woodLight, PAL.woodDark);
    c.boxOutline(4, 19, 24, 4, PAL.woodMid, PAL.woodDark);
    c.rect(6, 23, 3, 4, PAL.woodDark);
    c.rect(23, 23, 3, 4, PAL.woodDark);
    c.save('park-bench.png');
  }

  // Wooden Bridge (32x32)
  {
    const c = new PixelCanvas(32, 32);
    c.rect(0, 0, 32, 32, PAL.waterMid);
    c.boxOutline(0, 6, 32, 20, PAL.woodLight, PAL.woodDark);
    for (let x = 2; x < 30; x += 5) {
      c.rect(x, 8, 1, 16, PAL.woodMid);
    }
    c.rect(0, 6, 32, 3, PAL.woodDark);
    c.rect(0, 23, 32, 3, PAL.woodDark);
    c.save('wooden-bridge.png');
  }

  // Village Mailbox & Signboard (32x32)
  {
    const c = new PixelCanvas(32, 32);
    c.ellipse(16, 28, 7, 2, PAL.shadow);
    c.rect(14, 16, 4, 12, PAL.woodDark);
    c.boxOutline(10, 9, 12, 9, PAL.roofBlueHi, PAL.roofBlueLo);
    c.rect(12, 12, 8, 2, PAL.creamWall);
    c.outlinePixels();
    c.save('village-mailbox.png');
  }

  // Flower Pot (32x32)
  {
    const c = new PixelCanvas(32, 32);
    c.ellipse(16, 27, 6, 2, PAL.shadow);
    c.boxOutline(11, 18, 10, 9, PAL.roofCedar, PAL.woodDark);
    c.ellipse(16, 14, 7, 5, PAL.leafMid);
    c.rect(12, 11, 3, 3, PAL.pinkHi);
    c.rect(17, 13, 3, 3, PAL.windowGlow);
    c.outlinePixels();
    c.save('flower-pot.png');
  }

  // Consistency Milestone Exclusive Rewards
  // 15-Day Milestone: Exclusive Cottage (64x72)
  {
    const c = new PixelCanvas(64, 72);
    c.ellipse(32, 65, 27, 5, PAL.shadow);
    c.boxOutline(44, 6, 8, 16, PAL.stoneMid, PAL.stoneDark);
    c.boxOutline(8, 30, 48, 32, '#FFFDF9', PAL.outline);
    drawRoof(c, 5, 13, 54, 19, PAL.pinkHi, PAL.pink, PAL.pinkLo, true);
    c.rect(10, 48, 44, 4, PAL.woodLight);
    drawWindow(c, 13, 36, 8, 8, PAL.roofGreen);
    drawWindow(c, 43, 36, 8, 8, PAL.roofGreen);
    drawDoor(c, 27, 45, 10, 16);
    c.rect(12, 58, 8, 4, PAL.leafHi);
    c.rect(44, 58, 8, 4, PAL.leafHi);
    c.outlinePixels();
    c.save('exclusive-cottage.png');
  }

  // 30-Day Milestone: Grand Library (96x78, 3x2)
  {
    const c = new PixelCanvas(96, 78);
    c.ellipse(48, 71, 43, 5, PAL.shadow);
    c.boxOutline(6, 26, 84, 44, PAL.creamWall, PAL.outline);
    drawRoof(c, 4, 10, 88, 18, PAL.roofBlueHi, PAL.roofBlue, PAL.roofBlueLo, true);
    c.boxOutline(38, 2, 20, 12, PAL.creamWall, PAL.outline);
    drawRoof(c, 36, 0, 24, 5, PAL.roofGreenHi, PAL.roofGreen, PAL.roofGreenLo, true);
    c.rect(44, 6, 8, 5, PAL.windowGlow);
    for (const wx of [13, 27, 61, 75]) {
      c.boxOutline(wx, 33, 8, 22, PAL.windowGlow, PAL.roofBlueLo);
    }
    drawDoor(c, 41, 46, 14, 23);
    c.outlinePixels();
    c.save('grand-library.png');
  }

  // 60-Day Milestone: Royal Garden (64x64, 2x2)
  {
    const c = new PixelCanvas(64, 64);
    c.boxOutline(2, 2, 60, 60, PAL.leafMid, PAL.leafDark);
    c.rect(26, 2, 12, 60, PAL.creamShade);
    c.rect(2, 26, 60, 12, PAL.creamShade);
    c.ellipse(32, 32, 13, 12, PAL.stoneLight);
    c.ellipse(32, 32, 9, 8, PAL.waterMid);
    c.rect(30, 22, 4, 10, PAL.waterFoam);
    for (const [cx, cy] of [[12, 12], [52, 12], [12, 52], [52, 52]]) {
      c.ellipse(cx, cy, 8, 7, PAL.pink);
      c.ellipse(cx - 1, cy - 1, 5, 4, PAL.pinkHi);
    }
    c.save('royal-garden.png');
  }

  // 100-Day Milestone: Grand Castle (96x84, 3x2)
  {
    const c = new PixelCanvas(96, 84);
    c.ellipse(48, 77, 44, 5, PAL.shadow);
    // Side towers
    c.boxOutline(8, 22, 18, 52, PAL.stoneLight, PAL.outline);
    c.boxOutline(70, 22, 18, 52, PAL.stoneLight, PAL.outline);
    drawRoof(c, 6, 8, 22, 15, PAL.roofBlueHi, PAL.roofBlue, PAL.roofBlueLo, true);
    drawRoof(c, 68, 8, 22, 15, PAL.roofBlueHi, PAL.roofBlue, PAL.roofBlueLo, true);
    // Keep body
    c.boxOutline(22, 28, 52, 46, PAL.creamWall, PAL.outline);
    drawRoof(c, 34, 4, 28, 16, PAL.roofGreenHi, PAL.roofGreen, PAL.roofGreenLo, true);
    c.boxOutline(36, 18, 24, 14, PAL.creamWall, PAL.outline);
    c.rect(45, 0, 6, 5, PAL.pinkHi);
    for (const wx of [13, 29, 60, 76]) {
      drawWindow(c, wx, 36, 7, 10, PAL.roofBlueLo);
    }
    drawDoor(c, 41, 50, 14, 23);
    c.outlinePixels();
    c.save('grand-castle.png');
  }
}

genTerrain();
genRoads();
genBuildings();
genNatureInfraDecor();

console.log('Generated all pixel-art PNG sprites in', OUT_DIR);
