import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { diff, money } from './thumbnails';

const root = join(import.meta.dirname, '..');
/** Width and height from a PNG's IHDR chunk. */
const size = (f: string) => {
  const b = readFileSync(join(root, f));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

describe('thumbnails helpers', () => {
  it('formats the API decimals as dollars and subtracts in cents', () => {
    expect(money('648.36')).toBe('$648.36');
    expect(money('4815')).toBe('$4,815.00');
    expect(diff('442.98', '385.02')).toBe('57.96');
    expect(diff('385.02', '442.98')).toBe('-57.96');
  });
});

// `bun run thumbnails` writes these from the running app; they are committed for Devpost, YouTube and the README
describe('the committed images', () => {
  it('docs/thumbnail.png is 1500 x 1000 and docs/youtube-thumb.png is 1280 x 720', () => {
    expect(size('docs/thumbnail.png')).toEqual({ w: 1500, h: 1000 });
    expect(size('docs/youtube-thumb.png')).toEqual({ w: 1280, h: 720 });
  });

  it('every gallery image is 3:2 and has a caption', () => {
    const captions = readFileSync(join(root, 'docs/gallery/CAPTIONS.md'), 'utf8');
    const files = [...captions.matchAll(/^- (\d\d-[\w-]+\.png): .{20,}$/gm)].map((m) => m[1]!);
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const f of files) {
      expect(existsSync(join(root, 'docs/gallery', f)), f).toBe(true);
      const { w, h } = size(`docs/gallery/${f}`);
      expect(w * 2, f).toBe(h * 3);
    }
  });
});
