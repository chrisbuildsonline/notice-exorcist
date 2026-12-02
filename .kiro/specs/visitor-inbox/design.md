# Design: visitor-inbox

## Layout
```
apps/web/
  proxy.ts                         new: proxy, config (Next 16 proxy)
  lib/visitor.ts                   new: VISITOR_COOKIE, VISITOR_MAX_AGE, parseVisitor, visitorFromCookieHeader,
                                   visitorOf, currentVisitor
  lib/visitor.test.ts              new [unit]
  lib/db.ts                        visitor column in CREATE TABLE; migrate adds it to an old store; index
  lib/intake.ts                    optional visitor on fileNotice, fileSpecimen, filedSpecimen, restartSpecimen,
                                   listNotices
  lib/visitor-inbox.test.ts        new [integration]
  app/page.tsx                     listNotices(await currentVisitor())
  app/api/specimens/route.ts       passes visitorOf(req) to reuse, restart and filing
  app/api/notices/route.ts         passes visitorOf(req) to fileNotice
e2e/
  visitor-inbox.spec.ts            new [e2e]
```
The code agent writes only the non-test files above. The test agent writes only the three test files. Everything else is a human step (section 7 and task 7).

## Why this shape
The proxy is the one place that makes an id, so every page and route sees one on a running server. It sets the id on the request as well as the response, so the first request of a new browser (the inbox, or a form POST) already has it and files or lists under it. The store keeps a nullable column instead of a table of visitors: a visitor has no data besides its id, and NULL marks the owner's notices (email), which every inbox lists. Each intake function takes the visitor as an optional last parameter, with `undefined` meaning no filter, so the existing calls and tests keep their meaning.

## 1. `lib/visitor.ts`
```ts
export const VISITOR_COOKIE = 'nx_visitor';
export const VISITOR_MAX_AGE = 60 * 60 * 24 * 365;          // 31536000 s
const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseVisitor(value: string | null | undefined): string | null;       // V4.test(value) ? lower : null
export function visitorFromCookieHeader(header: string | null | undefined): string | null;
export const visitorOf = (req: Request) => visitorFromCookieHeader(req.headers.get('cookie'));
export async function currentVisitor(): Promise<string | null> {
  const { cookies } = await import('next/headers');
  return parseVisitor((await cookies()).get(VISITOR_COOKIE)?.value);
}
```
- `visitorFromCookieHeader` splits on `;`, trims each part, takes the first part whose name before `=` is exactly `nx_visitor`, and parses the rest. No `decodeURIComponent`: a valid id has no encoded characters, so anything encoded fails the check.
- `V4` is anchored and has no quantifier on a group, so a long value fails fast. No trim: `' <id>'` is not valid (R1.2).
- `next/headers` is imported inside `currentVisitor`, so importing the module in the proxy or in Vitest does not touch it (R1.6).

## 2. `proxy.ts`
```ts
import { type NextRequest, NextResponse } from 'next/server';
import { parseVisitor, VISITOR_COOKIE, VISITOR_MAX_AGE } from './lib/visitor';

const isHttps = (r: NextRequest) => {
  const fwd = r.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  return fwd ? fwd === 'https' : r.nextUrl.protocol === 'https:';
};

export function proxy(request: NextRequest) {
  if (parseVisitor(request.cookies.get(VISITOR_COOKIE)?.value)) return NextResponse.next();
  const id = crypto.randomUUID();
  request.cookies.set(VISITOR_COOKIE, id);                    // rewrites request.headers' cookie
  const res = NextResponse.next({ request: { headers: request.headers } });
  res.cookies.set(VISITOR_COOKIE, id, { httpOnly: true, sameSite: 'lax', path: '/', secure: isHttps(request), maxAge: VISITOR_MAX_AGE });
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon\\.ico|.*\\..*).*)'] };
```
- `request.cookies.set` replaces a bad value with the new id in the request's `Cookie` header and keeps other cookies (R2.7). `NextResponse.next({ request: { headers } })` makes Next pass that header on: the response carries `x-middleware-override-headers` (with `cookie`) and `x-middleware-request-cookie`, which the unit test reads (R2.3).
- Render terminates TLS in front of the app, so the app sees `http` with `x-forwarded-proto: https`. The header wins when present (R2.5).
- The matcher has one entry, in the form of the Next docs example. It skips every path with a dot; no page or API path of the app has one (notice and draft ids are UUIDs). It matches `/api/inbound` and `/api/health` too; a cookie on those answers is harmless and keeps the rule simple.
- `crypto.randomUUID()` is the Web Crypto global, available in the Node runtime that Next 16 runs the proxy on. No dependency.

## 3. `lib/db.ts`
- `CREATE TABLE IF NOT EXISTS notices` gains `visitor TEXT` as its last column (R3.6).
- `migrate()`, after `db.exec(SCHEMA)`:
  ```ts
  const cols = db.prepare('PRAGMA table_info(notices)').all() as { name: string }[];
  if (!cols.some((c) => c.name === 'visitor')) db.exec('ALTER TABLE notices ADD COLUMN visitor TEXT');
  db.exec('CREATE INDEX IF NOT EXISTS notices_visitor ON notices(visitor)');
  ```
  The index is not in `SCHEMA`, because on an old store `SCHEMA` runs before the column exists (R3.5). `ALTER TABLE ... ADD COLUMN` with no default rewrites no row and keeps every value (R3.3).

## 4. `lib/intake.ts`
```ts
export function fileNotice(input: { bytes; filename; source; visitor?: string | null }): { id; settled };
export function fileSpecimen(id = SPECIMENS[0]!.id, visitor?: string | null);
export function filedSpecimen(id = SPECIMENS[0]!.id, visitor?: string | null): string | null;
export function restartSpecimen(id = SPECIMENS[0]!.id, visitor?: string | null): string | null;
export const listNotices = (visitor?: string | null) => NoticeRow[];
```
- `fileNotice` adds `visitor` to its `INSERT`, binding `input.visitor ?? null`.
- One helper builds the filter, so the three readers cannot drift:
  ```ts
  /** undefined: no filter. null: owner rows only. An id: that visitor's rows (and, with owner, owner rows too). */
  function scope(visitor: string | null | undefined, owner: boolean): { sql: string; args: string[] } {
    if (visitor === undefined) return { sql: '1 = 1', args: [] };
    if (visitor === null) return { sql: 'visitor IS NULL', args: [] };
    return owner ? { sql: '(visitor = ? OR visitor IS NULL)', args: [visitor] } : { sql: 'visitor = ?', args: [visitor] };
  }
  ```
  `listNotices` uses `scope(visitor, true)` (R5.1 to R5.3). `filedSpecimen` and `restartSpecimen` use `scope(visitor, false)` in their `SELECT`, added with `AND` to the existing `source = 'specimen' AND filename = ?` (R6.1). Every value is a bound parameter.
- `restartSpecimen` deletes only for the row its scoped `SELECT` found, so another visitor's copy is never reset (R6.4). `source = 'specimen'` already keeps uploads and email notices out (R6.5).
- `NoticeRow` and `COLS` do not change: no screen shows the visitor id (R9.1).
- `seedSpecimens` calls `fileSpecimen(s.id)` as today, so it files owner notices (R4.6).

## 5. The routes and the page
- `app/api/notices/route.ts`: `fileNotice({ bytes, filename, source: 'upload', visitor: visitorOf(request) })`. `request` is the original, since `cappedRequest` copies the headers anyway.
- `app/api/specimens/route.ts`:
  ```ts
  const visitor = visitorOf(req);
  if (form?.get('reuse') === '1') {
    const existing = filedSpecimen(specimen, visitor) ?? restartSpecimen(specimen, visitor);
    ...
  }
  const filed = fileSpecimen(specimen, visitor);
  ```
  `specimen` can be `undefined`; the default parameter still picks the Form 29. The `open=1` branch is unchanged (R6.6).
- `app/page.tsx`: `const visitor = await currentVisitor();` then `listNotices(visitor)`. Nothing else on the page changes; `empty`, `total` and the caption already come from `views` (R5.5).
- `app/api/inbound/route.ts` keeps calling `fileNotice` with no visitor, so forwarded notices are owner notices (R4.5).
- With no valid id (R8.2), `visitorOf` returns `null`: the route stores NULL and reuses only NULL copies. The existing route tests send no cookie and file NULL rows, so their reuse cases still find their own rows.

## 6. Tests
- `lib/visitor.test.ts` builds `new NextRequest(url, { headers })` from `next/server` and calls `proxy` directly. It reads `res.cookies.get('nx_visitor')` and the raw `set-cookie` header for `HttpOnly`, `SameSite=lax`, `Path=/`, `Max-Age=31536000` and `Secure`, and `request.cookies.get('nx_visitor')` and `res.headers.get('x-middleware-request-cookie')` for the id passed on. For the matcher it builds `new RegExp('^' + config.matcher[0] + '$')` and tests paths; the pattern is written so it works as a plain regex.
- `lib/visitor-inbox.test.ts` uses `freshDataDir()`, two fixed ids (A and B), and calls the route handlers with `new Request(url, { method: 'POST', body, headers: { cookie: 'nx_visitor=' + id } })`. The old-schema case writes a `notices.db` with the `CREATE TABLE notices` of today (copied into the test as a literal), inserts rows with `node:sqlite`, then opens it with `openDb`.
- `e2e/visitor-inbox.spec.ts` runs on the main server (3210), in the `chromium` project. Other specs have filed notices there under the shared e2e cookie, and `inbox.spec.ts` forwards an email there, so the test does not expect an inbox to be empty. It finds a visitor's new notice as the one row link that was not in that inbox before the press (or the notice page Try a specimen opened, when the inbox was empty and `open=1` applied).

## 7. Changes outside the allowlists (human, task 7)
- `README.md`: the Deploy on Render paragraph already describes F29. Add `visitor-inbox` to the spec list, change "Fifteen features" to sixteen, and update the ticked and open task counts (`test/writeup.test.ts` recounts them).
- `docs/DEVPOST.md`: a note that each browser has its own inbox through an httpOnly visitor cookie, that forwarded notices are listed in every inbox, and that a notice's page stays reachable by its link.
- `playwright.config.ts` already gives every context the shared cookie. No change, unless an existing spec turns out to use a context with no cookie that then misses notices filed by another.
- Any existing test that fails only because of F29 gets the matching change. None is expected (R8.3).

## 8. Decisions
1. A cookie, not a URL token. The inbox URL stays `/`, and the cookie works for plain form POSTs with no JavaScript.
2. httpOnly and SameSite=Lax. Page scripts cannot read it, and a cross-site POST to `/api/specimens` carries no cookie, so it gets a fresh id from the proxy and cannot reuse or restart the visitor's copy.
3. NULL means owner. Forwarded email has no browser, and the inbox owner reads every inbox on a local install, so listing NULL rows everywhere keeps email working without a second id scheme.
4. `undefined` and `null` mean different things. `undefined` keeps the old unscoped behaviour for direct calls and tests; `null` is the route's "no visitor" and touches only owner rows, so a request with no cookie never reaches a visitor's copy.
5. A notice's page is not scoped. Its id is a random UUID, links get shared on purpose (the README points at a notice), and scoping every route would change the approval and export tests for no gain the jury asked for.
