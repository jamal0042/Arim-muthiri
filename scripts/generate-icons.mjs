import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) {
    c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([length, name, data, crc]);
}

const glyph = ["10001", "11011", "10101", "10101", "10001", "10001", "10001"];

function createPng(size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  const radius = Math.round(size * 0.22);
  const unit = Math.max(1, Math.floor((size - Math.round(size * 0.24)) / 7));
  const glyphX = Math.floor((size - unit * 5) / 2);
  const glyphY = Math.floor((size - unit * 7) / 2);

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x += 1) {
      const offset = rowStart + 1 + x * 4;
      let r = 15;
      let g = 118;
      let b = 110;
      let a = 255;

      const nearestX = Math.min(Math.max(x, radius), size - radius);
      const nearestY = Math.min(Math.max(y, radius), size - radius);
      const outside = (x - nearestX) ** 2 + (y - nearestY) ** 2 > radius ** 2;

      if (outside) {
        a = 0;
      } else {
        const gx = Math.floor((x - glyphX) / unit);
        const gy = Math.floor((y - glyphY) / unit);
        if (gx >= 0 && gx < 5 && gy >= 0 && gy < 7 && glyph[gy][gx] === "1") {
          r = 255;
          g = 255;
          b = 255;
        }
      }

      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      raw[offset + 3] = a;
    }
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const iconsDir = join(process.cwd(), "public", "icons");
mkdirSync(iconsDir, { recursive: true });
mkdirSync(join(process.cwd(), "app"), { recursive: true });

for (const [name, size] of [
  ["icon-192.png", 192],
  ["icon-512.png", 512],
  ["icon-180.png", 180],
]) {
  writeFileSync(join(iconsDir, name), createPng(size));
}
writeFileSync(join(process.cwd(), "app", "icon.png"), createPng(64));
console.log("Icônes PWA générées.");
