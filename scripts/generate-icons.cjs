'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');
const resedit = require('resedit');

const SVG_SOURCE = `<svg width="256" height="256" viewBox="0 0 256 256" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="slabBg" x1="24" y1="16" x2="232" y2="240" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#262B36"/>
      <stop offset="100%" stop-color="#161922"/>
    </linearGradient>
    <linearGradient id="notePaper" x1="60" y1="42" x2="188" y2="208" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFE082"/>
      <stop offset="100%" stop-color="#FBBC04"/>
    </linearGradient>
  </defs>
  <rect x="16" y="16" width="224" height="224" rx="52" fill="url(#slabBg)"/>
  <rect x="17.5" y="17.5" width="221" height="221" rx="50.5" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="3"/>
  <path d="M64 56C64 47.1634 71.1634 40 80 40H156L194 78V192C194 200.837 186.837 208 178 208H80C71.1634 208 64 200.837 64 192V56Z" fill="url(#notePaper)"/>
  <path d="M156 40L194 78H168C161.373 78 156 72.6274 156 66V40Z" fill="#E39A00"/>
  <rect x="86" y="76" width="54" height="12" rx="6" fill="#202124" fill-opacity="0.86"/>
  <rect x="86" y="106" width="84" height="9" rx="4.5" fill="#202124" fill-opacity="0.45"/>
  <rect x="86" y="128" width="68" height="9" rx="4.5" fill="#202124" fill-opacity="0.45"/>
  <circle cx="94" cy="162" r="10" fill="#202124" fill-opacity="0.86"/>
  <path d="M89.5 162L92.6 165.1L98.8 158.9" stroke="#FFE082" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="112" y="157.5" width="38" height="9" rx="4.5" fill="#202124" fill-opacity="0.45"/>
  <circle cx="192" cy="192" r="40" fill="#1C2029" stroke="#FBBC04" stroke-width="5"/>
  <path d="M179 187V180C179 172.82 184.82 167 192 167C199.18 167 205 172.82 205 180V187" stroke="#FFF8E1" stroke-width="5.5" stroke-linecap="round"/>
  <rect x="172" y="187" width="40" height="28" rx="7" fill="#FBBC04"/>
  <circle cx="192" cy="199" r="3.8" fill="#1C2029"/>
  <rect x="190.4" y="201" width="3.2" height="7" rx="1.6" fill="#1C2029"/>
</svg>`;

/**
 * Encodes raw RGBA pixels (top-down) into a 32-bit BGRA BITMAPINFOHEADER DIB for Windows .ico.
 */
function encodeDibEntry(size, rgbaBuffer) {
  const xorSize = size * size * 4;
  const andStride = Math.ceil(size / 32) * 4;
  const andSize = andStride * size;
  const headerSize = 40;
  const dib = Buffer.alloc(headerSize + xorSize + andSize);

  dib.writeUInt32LE(headerSize, 0); // biSize
  dib.writeInt32LE(size, 4); // biWidth
  dib.writeInt32LE(size * 2, 8); // biHeight (XOR + AND)
  dib.writeUInt16LE(1, 12); // biPlanes
  dib.writeUInt16LE(32, 14); // biBitCount
  dib.writeUInt32LE(0, 16); // biCompression = BI_RGB
  dib.writeUInt32LE(xorSize + andSize, 20); // biSizeImage

  for (let y = 0; y < size; y++) {
    const srcRow = (size - 1 - y) * size * 4; // DIB rows are bottom-up
    const dstRow = headerSize + y * size * 4;
    const andRow = headerSize + xorSize + y * andStride;

    for (let x = 0; x < size; x++) {
      const si = srcRow + x * 4;
      const di = dstRow + x * 4;
      const r = rgbaBuffer[si];
      const g = rgbaBuffer[si + 1];
      const b = rgbaBuffer[si + 2];
      const a = rgbaBuffer[si + 3];

      dib[di] = b;
      dib[di + 1] = g;
      dib[di + 2] = r;
      dib[di + 3] = a;

      if (a === 0) {
        const byteIdx = andRow + (x >> 3);
        dib[byteIdx] |= 1 << (7 - (x & 7));
      }
    }
  }

  return dib;
}

function buildIcoBuffer(entries) {
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICON
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const entry of entries) {
    const dir = Buffer.alloc(16);
    dir.writeUInt8(entry.size >= 256 ? 0 : entry.size, 0); // width
    dir.writeUInt8(entry.size >= 256 ? 0 : entry.size, 1); // height
    dir.writeUInt8(0, 2); // colorCount
    dir.writeUInt8(0, 3); // reserved
    dir.writeUInt16LE(1, 4); // planes
    dir.writeUInt16LE(32, 6); // bitCount
    dir.writeUInt32LE(entry.data.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    offset += entry.data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.data)]);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 600,
    height: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  try {
    await win.loadURL('data:text/html;charset=utf-8,<html><body style="margin:0;background:transparent;"></body></html>');
    const rendered = await win.webContents.executeJavaScript(`
      (async () => {
        const svg = ${JSON.stringify(SVG_SOURCE)};
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = url;
        });

        const sizes = [16, 24, 32, 48, 64, 128, 256, 512];
        const results = {};
        for (const size of sizes) {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.clearRect(0, 0, size, size);
          ctx.drawImage(img, 0, 0, size, size);

          const dataUrl = canvas.toDataURL('image/png');
          let rgbaBase64 = null;
          if (size < 256) {
            const imgData = ctx.getImageData(0, 0, size, size);
            const bytes = imgData.data;
            let bin = '';
            const chunk = 0x8000;
            for (let i = 0; i < bytes.length; i += chunk) {
              bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
            }
            rgbaBase64 = btoa(bin);
          }
          results[size] = {
            pngBase64: dataUrl.split(',')[1],
            rgbaBase64
          };
        }
        URL.revokeObjectURL(url);
        return results;
      })()
    `);

    const icoSizes = [16, 24, 32, 48, 64, 128, 256];
    const icoEntries = icoSizes.map((size) => {
      if (size === 256) {
        return {
          size,
          data: Buffer.from(rendered[size].pngBase64, 'base64'),
        };
      }
      const rgba = Buffer.from(rendered[size].rgbaBase64, 'base64');
      return {
        size,
        data: encodeDibEntry(size, rgba),
      };
    });

    const icoBuffer = buildIcoBuffer(icoEntries);
    const parsed = resedit.Data.IconFile.from(icoBuffer);
    if (!parsed.icons || parsed.icons.length !== icoSizes.length) {
      throw new Error(`Expected ${icoSizes.length} icon entries, got ${parsed.icons?.length}`);
    }

    const rootDir = path.resolve(__dirname, '..');
    const buildDir = path.join(rootDir, 'build');
    const electronDir = path.join(rootDir, 'electron');
    fs.mkdirSync(buildDir, { recursive: true });

    fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuffer);
    fs.writeFileSync(path.join(electronDir, 'icon.ico'), icoBuffer);
    fs.writeFileSync(path.join(buildDir, 'icon.png'), Buffer.from(rendered[512].pngBase64, 'base64'));

    console.log(
      `ICONS_GENERATED entries=${parsed.icons.length} icoBytes=${icoBuffer.length}`
    );
    app.exit(0);
  } catch (err) {
    console.error('ICON_GEN_FAILED', err);
    app.exit(1);
  }
});
