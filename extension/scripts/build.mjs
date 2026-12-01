import { build } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

function makeIconPng(size) {
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    return (c ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.concat([t, data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(crcBuf), 0);
    return Buffer.concat([len, t, data, crc]);
  }
  const raw = Buffer.alloc(size * (1 + size * 4));
  const cx = size / 2;
  const cy = size / 2;
  for (let y = 0; y < size; y++) {
    const row = y * (1 + size * 4);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const idx = row + 1 + x * 4;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= size * 0.45) {
        // Blue circle with white accessibility star/A
        const inCore = dist <= size * 0.16 || (Math.abs(x - cx) < size * 0.08 && y > cy * 0.55);
        if (inCore) {
          raw[idx] = 255; raw[idx + 1] = 255; raw[idx + 2] = 255; raw[idx + 3] = 255;
        } else {
          raw[idx] = 15; raw[idx + 1] = 76; raw[idx + 2] = 129; raw[idx + 3] = 255;
        }
      } else {
        raw[idx] = 0; raw[idx + 1] = 0; raw[idx + 2] = 0; raw[idx + 3] = 0;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function run() {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  // 1. Build popup (React + Tailwind)
  await build({
    root: path.join(rootDir, 'src/popup'),
    base: './',
    plugins: [react()],
    css: {
      postcss: path.join(rootDir, 'postcss.config.cjs'),
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      rollupOptions: {
        input: path.join(rootDir, 'src/popup/popup.html'),
        output: {
          entryFileNames: 'popup.js',
          chunkFileNames: 'chunks/[name].js',
          assetFileNames: 'assets/[name][extname]',
        },
      },
    },
  });

  // 2. Build content script (self-contained IIFE for MV3)
  await build({
    root: rootDir,
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: path.join(rootDir, 'src/content/index.ts'),
        name: 'AccessLayerContent',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // 3. Build background service worker (ESM)
  await build({
    root: rootDir,
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: path.join(rootDir, 'src/background/index.ts'),
        formats: ['es'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // 4. Copy manifest.json, icons, and fonts
  fs.copyFileSync(path.join(rootDir, 'manifest.json'), path.join(distDir, 'manifest.json'));

  const iconsDir = path.join(distDir, 'icons');
  fs.mkdirSync(iconsDir, { recursive: true });
  for (const s of [16, 48, 128]) {
    fs.writeFileSync(path.join(iconsDir, `icon${s}.png`), makeIconPng(s));
  }

  const srcFonts = path.join(rootDir, 'public/fonts');
  const dstFonts = path.join(distDir, 'fonts');
  fs.mkdirSync(dstFonts, { recursive: true });
  if (fs.existsSync(srcFonts)) {
    for (const file of fs.readdirSync(srcFonts)) {
      fs.copyFileSync(path.join(srcFonts, file), path.join(dstFonts, file));
    }
  }

  console.log('[extension] Built MV3 bundle in', distDir);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
