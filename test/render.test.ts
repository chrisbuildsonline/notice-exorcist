import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');

// item 6: hosting on the Render free tier from the repo's Blueprint
describe('render.yaml', () => {
  const y = read('render.yaml');
  it('is one free Docker web service built from the repo Dockerfile, checked at /api/health', () => {
    expect(y).toMatch(/^\s+- type: web$/m);
    expect(y).toMatch(/^\s+runtime: docker$/m);
    expect(y).toMatch(/^\s+plan: free$/m);
    expect(y).toMatch(/^\s+dockerfilePath: \.\/Dockerfile$/m);
    expect(y).toMatch(/^\s+healthCheckPath: \/api\/health$/m);
  });

  it('generates INBOUND_SECRET on Render and commits no secret value', () => {
    expect(y).toMatch(/- key: INBOUND_SECRET\n\s+generateValue: true/);
    expect(y).not.toMatch(/^\s+value:/m);
  });

  it('the health path is a real route, and the Dockerfile checks the same path', () => {
    expect(read('apps/web/app/api/health/route.ts')).toContain('export function GET');
    expect(read('Dockerfile')).toMatch(/^HEALTHCHECK .*\/api\/health/m);
  });

  it('the README has the Blueprint deploy link and the live URL', () => {
    const readme = read('README.md');
    expect(readme).toContain('https://render.com/deploy?repo=https://github.com/chrisbuildsonline/notice-exorcist');
    expect(readme).toContain('Live at https://notice-exorcist.onrender.com');
    expect(readme).not.toMatch(/pending deploy/i);
  });
});
