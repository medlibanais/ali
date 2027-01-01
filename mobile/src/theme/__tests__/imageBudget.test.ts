// Background images ship inside the app: each one needs a known source and a
// small size. Files are listed in assets/images/CREDITS.md.

import fs from 'fs';
import path from 'path';

const IMAGES = path.join(__dirname, '../../../assets/images');
const KB = 1024;
const BUDGET: Record<string, number> = {
  'horizon-dusk.webp': 60 * KB,
  'grain.webp': 12 * KB,
};
const FOLDER_BUDGET = 100 * KB;

const onDisk = fs.readdirSync(IMAGES).filter((f) => f !== 'CREDITS.md').sort();
const size = (file: string) => fs.statSync(path.join(IMAGES, file)).size;

describe('background images', () => {
  it('lists every file in CREDITS.md, and nothing that is gone', () => {
    const credits = fs.readFileSync(path.join(IMAGES, 'CREDITS.md'), 'utf8');
    const listed = Array.from(credits.matchAll(/^\| `([^`]+)` \|/gm), (m) => m[1]).sort();
    expect(listed).toEqual(onDisk);
  });

  it('keeps every file under its own budget', () => {
    expect(Object.keys(BUDGET).sort()).toEqual(onDisk);
    expect(onDisk.filter((f) => size(f) > BUDGET[f])).toEqual([]);
  });

  it('keeps the folder under budget', () => {
    expect(fs.readdirSync(IMAGES).reduce((sum, f) => sum + size(f), 0)).toBeLessThanOrEqual(FOLDER_BUDGET);
  });
});
