import {crc32, deflateSync} from 'node:zlib';
import {expect, type Page} from '@playwright/test';

// Small deterministic PNG writer for exact RGBA samples. No platform font or image library required.
function uint(value: number) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(value);
  return b;
}

function chunk(tag: string, value: Buffer) {
  const data = Buffer.concat([Buffer.from(tag), value]);
  return Buffer.concat([uint(value.length), data, uint(crc32(data))]);
}

function png(width: number, height: number, color: (x: number, y: number) => number) {
  const row = 1 + width * 4;
  const pixels = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      pixels.writeUInt32BE(color(x, y), row * y + 1 + x * 4);
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([uint(width), uint(height), Buffer.from([8, 6, 0, 0, 0])])),
    chunk('IDAT', deflateSync(pixels, {level: 2})), chunk('IEND', Buffer.alloc(0))]);
}

function file(name: string, buffer: Buffer) {
  return {name, mimeType: 'image/png', buffer};
}

// Different corners expose rotations and clipping. The center shows the background through the logo.
export const logo = file('event-logo.png', png(400, 200, (x, y) => {
  if (x >= 150 && x < 250 && y >= 50 && y < 150) { return 0; }
  if (x < 100) { return y < 100 ? 0xf02030ff : 0x2050f0ff; }
  if (x >= 300) { return y < 100 ? 0x10e050ff : 0xffd020ff; }
  return (Math.floor(x / 50) + Math.floor(y / 50)) % 2 ? 0xffffffff : 0x000000ff;
}));
export const replacement = file('replacement-logo.png', png(300, 180, () => 0x00ffffff));
export const invalid = file('invalid-image.png', Buffer.from('broken'));
export const background = file('event-background.png', png(640, 360, (x, y) =>
  x < 80 && y < 80 ? 0xfa7040ff : 0x47206aff));

export function largeBackground() {
  // Seeded grain on one band keeps even the optimized upload above nginx's default 1 MiB.
  let seed = 143;
  return file('event-background-4k.png', png(3840, 2160, (x, y) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return y < 700 ? ((seed | 255) >>> 0) : 0x47206aff;
  }));
}

export async function expectPattern(page: Page) {
  const image = page.locator('app-connect img.logo');
  await expect(image).toHaveJSProperty('naturalWidth', 400);
  await expect(image).toHaveJSProperty('naturalHeight', 200);
  await expect(image).toHaveCSS('object-fit', 'contain');
  await expect(page.locator('.theme-background')).toHaveJSProperty('naturalWidth', 640);
  const rect = await image.boundingBox();
  const width = Math.min(rect.width, rect.height * 2);
  const height = width / 2;
  const samples = [[.125, .25], [.875, .25], [.125, .75], [.875, .75], [.5, .5]].map(([x, y]) =>
    [rect.x + rect.width / 2 + (x - .5) * width, rect.y + rect.height / 2 + (y - .5) * height]);
  samples.push([15, 15]);
  const screenshot = await page.screenshot({scale: 'css'});
  const colors = await page.evaluate(async ({data, points}) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const context = canvas.getContext('2d');
    context.drawImage(img, 0, 0);
    return points.map(([x, y]) => Array.from(context.getImageData(x, y, 1, 1).data).slice(0, 3));
  }, {data: screenshot.toString('base64'), points: samples});
  const expected = [[240, 32, 48], [16, 224, 80], [32, 80, 240], [255, 208, 32], [71, 32, 106], [250, 112, 64]];
  // A breathing logo varies from .9 to 1 opacity. Compare interiors, away from antialiased edges.
  expected.forEach((rgb, i) => rgb.forEach((channel, j) =>
    expect(Math.abs(colors[i][j] - channel), 'sample ' + i + ': ' + colors[i]).toBeLessThan(26)));
}
