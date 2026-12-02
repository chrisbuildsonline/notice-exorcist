import { describe, expect, it } from 'vitest';
import { specimenDate } from './notice-view';
import { hostedDemo } from './reading';

describe('hostedDemo', () => {
  it('is on for Render (RENDER=true) or HOSTED_DEMO=1, off otherwise', () => {
    expect(hostedDemo({ RENDER: 'true' })).toBe(true);
    expect(hostedDemo({ HOSTED_DEMO: '1' })).toBe(true);
    expect(hostedDemo({})).toBe(false);
    expect(hostedDemo({ RENDER: 'false', HOSTED_DEMO: '0' })).toBe(false);
  });
});

describe('specimenDate', () => {
  const filed = '2026-12-02T10:00:00Z';
  it('dates the notice three days before filing and moves every other date by the same days', () => {
    expect(specimenDate('2026-10-27', '2026-10-27', filed)).toBe('2026-11-29');
    expect(specimenDate('2026-11-16', '2026-10-27', filed)).toBe('2026-12-19');
    expect(specimenDate('2026-10-08', '2026-10-27', filed)).toBe('2026-11-10');
  });

  it('leaves a missing or unreadable date as it is', () => {
    expect(specimenDate(null, '2026-10-27', filed)).toBeNull();
    expect(specimenDate('16/11/2026', '2026-10-27', filed)).toBe('16/11/2026');
    expect(specimenDate('2026-11-16', null, filed)).toBe('2026-11-16');
  });
});
