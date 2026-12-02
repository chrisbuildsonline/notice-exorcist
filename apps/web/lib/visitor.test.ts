import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from '../proxy';
import { parseVisitor, VISITOR_COOKIE, VISITOR_MAX_AGE, visitorFromCookieHeader, visitorOf } from './visitor';

// F29 (visitor-inbox) tasks 1 and 2: the visitor module and the proxy that gives each browser a visitor id.

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-9bbb-bbbbbbbbbbbb';
const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('the visitor module (task 1: R1.1 to R1.4, R1.6)', () => {
  it('names the cookie nx_visitor and keeps it for one year', () => {
    expect(VISITOR_COOKIE).toBe('nx_visitor');
    expect(VISITOR_MAX_AGE).toBe(31536000);
  });

  it('parseVisitor returns a v4 UUID as given, and an upper-case one lower-cased', () => {
    expect(parseVisitor(A)).toBe(A);
    expect(parseVisitor(B)).toBe(B);
    const fresh = crypto.randomUUID();
    expect(parseVisitor(fresh)).toBe(fresh);
    expect(parseVisitor(A.toUpperCase())).toBe(A);
    expect(parseVisitor('AAAAAAAA-aaaa-4AAA-8aaa-AAAAaaaaAAAA')).toBe(A);
  });

  it.each<[string, string | null | undefined]>([
    ['undefined', undefined],
    ['null', null],
    ['an empty string', ''],
    ['abc', 'abc'],
    ['a v1 UUID', 'aaaaaaaa-aaaa-1aaa-8aaa-aaaaaaaaaaaa'],
    ['a v4 UUID with variant c', 'aaaaaaaa-aaaa-4aaa-caaa-aaaaaaaaaaaa'],
    ['the id with a space before it', ` ${A}`],
    ['the id with a space after it', `${A} `],
    ['the id in double quotes', `"${A}"`],
    ['the id with one more character', `${A}a`],
  ])('parseVisitor returns null for %s', (_name, value) => {
    expect(parseVisitor(value)).toBeNull();
  });

  it.each<[string, string]>([
    [`nx_visitor=${A}`, A],
    [`theme=dark; nx_visitor=${A}; other=1`, A],
    [`nx_visitor=${A}; nx_visitor=${B}`, A],
  ])('visitorFromCookieHeader finds the id in %j', (header, id) => {
    expect(visitorFromCookieHeader(header)).toBe(id);
  });

  it.each<[string, string | null]>([
    ['a null header', null],
    ['an empty header', ''],
    ['another cookie with the id', `other=${A}`],
    ['a cookie whose name only ends in nx_visitor', `xnx_visitor=${A}`],
    ['a value that is not a UUID', 'nx_visitor=not-a-uuid'],
  ])('visitorFromCookieHeader returns null for %s', (_name, header) => {
    expect(visitorFromCookieHeader(header)).toBeNull();
  });

  it('visitorOf reads the Cookie header of a Request the same way', () => {
    const headers = [`nx_visitor=${A}`, `theme=dark; nx_visitor=${A}; other=1`, `nx_visitor=${A}; nx_visitor=${B}`, '', `other=${A}`, `xnx_visitor=${A}`, 'nx_visitor=not-a-uuid'];
    for (const cookie of headers) {
      const req = new Request('http://x/api/specimens', { headers: { cookie } });
      expect(visitorOf(req), cookie).toBe(visitorFromCookieHeader(cookie));
    }
    expect(visitorOf(new Request('http://x/'))).toBeNull();
  });

  it('has no top-level import from next/headers, so the proxy and Vitest can import it', () => {
    const src = readFileSync(join(import.meta.dirname, 'visitor.ts'), 'utf8');
    expect(src).not.toMatch(/^\s*(import|export)\b[^;(]*\bfrom\s*['"]next\/headers['"]/m);
    expect(src).not.toMatch(/^\s*import\s*['"]next\/headers['"]/m);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The proxy.

const request = (url: string, headers: Record<string, string> = {}) => new NextRequest(url, { headers });
/** The Set-Cookie lines of a response that set nx_visitor. */
const visitorSetCookies = (res: Response) => res.headers.getSetCookie().filter((c) => /^nx_visitor=/.test(c));

/** A request with no valid id: the response sets a new id, and the request passed on carries it. Returns the id. */
async function newId(req: NextRequest) {
  const res = await proxy(req);
  const id = res.cookies.get('nx_visitor')?.value;
  expect(id).toMatch(V4);
  const lines = visitorSetCookies(res);
  expect(lines).toHaveLength(1);
  const line = lines[0]!;
  expect(line.startsWith(`nx_visitor=${id};`)).toBe(true);
  expect(line).toMatch(/;\s*HttpOnly(;|$)/i);
  expect(line).toMatch(/;\s*SameSite=lax(;|$)/i);
  expect(line).toMatch(/;\s*Path=\/(;|$)/);
  expect(line).toMatch(/;\s*Max-Age=31536000(;|$)/i);
  expect(req.cookies.get('nx_visitor')?.value).toBe(id);
  expect(res.headers.get('x-middleware-request-cookie') ?? '').toContain(`nx_visitor=${id}`);
  // never a redirect or a rewrite
  expect(res.headers.get('location')).toBeNull();
  expect(res.headers.get('x-middleware-rewrite')).toBeNull();
  return { id: id!, line, res };
}

const secure = (line: string) => /;\s*Secure(;|$)/i.test(line);

describe('the proxy (task 2: R2.1 to R2.9, R9.2)', () => {
  it('gives a request with no cookie a new v4 id: httpOnly, SameSite=lax, Path=/, one year, no Secure on http', async () => {
    const { line } = await newId(request('http://localhost/'));
    expect(secure(line)).toBe(false);
  });

  it('gives two such requests two different ids', async () => {
    const one = await newId(request('http://localhost/'));
    const two = await newId(request('http://localhost/'));
    expect(one.id).not.toBe(two.id);
  });

  it('replaces a cookie value that is not a valid id, and keeps the other cookies on the request', async () => {
    const req = request('http://localhost/api/specimens', { cookie: 'nx_visitor=not-a-uuid; theme=dark' });
    const { id, res } = await newId(req);
    const passed = res.headers.get('x-middleware-request-cookie')!;
    expect(passed).toContain('theme=dark');
    expect(passed).not.toContain('not-a-uuid');
    expect(req.cookies.get('theme')?.value).toBe('dark');
    expect(req.cookies.get('nx_visitor')?.value).toBe(id);
  });

  it('leaves a request with a valid id as it is: no Set-Cookie for nx_visitor and nothing passed on', async () => {
    const req = request('http://localhost/', { cookie: `nx_visitor=${A}` });
    const res = await proxy(req);
    expect(visitorSetCookies(res)).toEqual([]);
    expect(res.cookies.get('nx_visitor')).toBeUndefined();
    expect(res.headers.get('x-middleware-request-cookie')).toBeNull();
    expect(req.cookies.get('nx_visitor')?.value).toBe(A);
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('x-middleware-rewrite')).toBeNull();
  });

  it('sets Secure on https, and on http behind a proxy that says https; not when the proxy says http', async () => {
    expect(secure((await newId(request('https://example.com/'))).line)).toBe(true);
    expect(secure((await newId(request('http://example.com/', { 'x-forwarded-proto': 'https' }))).line)).toBe(true);
    expect(secure((await newId(request('http://example.com/', { 'x-forwarded-proto': 'http' }))).line)).toBe(false);
  });

  it('has one matcher entry that covers every page and API route and skips static files', () => {
    expect(config.matcher).toHaveLength(1);
    const entry = (config.matcher as readonly string[])[0]!;
    const re = new RegExp(`^${entry}$`);
    for (const path of ['/', `/notices/${A}`, `/notices/${A}/exorcise`, '/api/notices', '/api/specimens', `/api/notices/${A}/confirm`]) {
      expect(re.test(path), path).toBe(true);
    }
    for (const path of ['/_next/static/chunks/x.js', '/_next/image', '/favicon.ico', '/specimen.png']) {
      expect(re.test(path), path).toBe(false);
    }
  });
});
