import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

// Pure-Node crisp antialiased PNG icon generator for 湯帳 YUCHŌ PWA icons
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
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

function encodePNG(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function sampleWaveDist(px, py, baseX, yTop, yBot, amp) {
  let minD = 999;
  const steps = 28;
  let prevX = baseX;
  let prevY = yTop;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const y = yTop + (yBot - yTop) * t;
    const x = baseX + Math.sin(t * Math.PI * 2) * amp;
    const d = distToSegment(px, py, prevX, prevY, x, y);
    if (d < minD) minD = d;
    prevX = x;
    prevY = y;
  }
  return minD;
}

function sampleBasinDist(px, py) {
  // Traditional onsen bowl arc in normalized [0..1] coords
  const cx = 0.5;
  const cy = 0.59;
  const rx = 0.21;
  const ry = 0.11;
  let minD = 999;
  const steps = 64;
  let prevX = null;
  let prevY = null;
  // Arc from -0.25*pi to 1.25*pi (open slightly at top)
  const startA = -0.18 * Math.PI;
  const endA = 1.18 * Math.PI;
  for (let i = 0; i <= steps; i++) {
    const a = startA + (endA - startA) * (i / steps);
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    if (prevX !== null) {
      const d = distToSegment(px, py, prevX, prevY, x, y);
      if (d < minD) minD = d;
    }
    prevX = x;
    prevY = y;
  }
  return minD;
}

function roundedRectSDF(px, py, halfW, halfH, r) {
  const qx = Math.abs(px - 0.5) - halfW + r;
  const qy = Math.abs(py - 0.5) - halfH + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const ai = [30, 53, 73];
  const gold = [212, 175, 106];
  const paper = [247, 244, 236];
  const shu = [200, 67, 43];

  const ss = 2; // 2x2 supersampling
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rAcc = 0, gAcc = 0, bAcc = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const nx = (x + (sx + 0.5) / ss) / size;
          const ny = (y + (sy + 0.5) / ss) / size;
          let col = ai;

          // Gold foil frame
          const frameD = Math.abs(roundedRectSDF(nx, ny, 0.435, 0.435, 0.13));
          if (frameD < 0.012) col = gold;

          // Inner washi circle
          const distC = Math.hypot(nx - 0.5, ny - 0.5);
          if (distC < 0.335) {
            col = paper;
            // Vermilion seal ring
            if (Math.abs(distC - 0.292) < 0.011) {
              col = shu;
            }
            // Three steam waves
            const d1 = sampleWaveDist(nx, ny, 0.38, 0.27, 0.48, 0.018);
            const d2 = sampleWaveDist(nx, ny, 0.50, 0.23, 0.47, 0.020);
            const d3 = sampleWaveDist(nx, ny, 0.62, 0.27, 0.48, 0.018);
            const dBasin = sampleBasinDist(nx, ny);
            if (Math.min(d1, d2, d3, dBasin) < 0.019) {
              col = shu;
            }
          }
          rAcc += col[0];
          gAcc += col[1];
          bAcc += col[2];
        }
      }
      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(rAcc / (ss * ss));
      rgba[idx + 1] = Math.round(gAcc / (ss * ss));
      rgba[idx + 2] = Math.round(bAcc / (ss * ss));
      rgba[idx + 3] = 255;
    }
  }
  return encodePNG(size, size, rgba);
}

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon-192.png'), renderIcon(192));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), renderIcon(512));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), renderIcon(180));
console.log('Generated PWA icons successfully.');
