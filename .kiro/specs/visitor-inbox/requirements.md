# Requirements: visitor-inbox

App: `apps/web`. Feature F29. Each browser gets its own inbox. A random visitor id in an httpOnly cookie marks the notices that browser filed, and the inbox lists only those, plus the notices forwarded by email. Try a specimen reopens or restarts only the visitor's own copy.

## Status: planned
Today the store has one inbox. `listNotices()` in `apps/web/lib/intake.ts` returns every row of `notices`, and `apps/web/app/page.tsx` lists them all. On the hosted app (notice-exorcist.onrender.com) every visitor sees every other visitor's notices. `filedSpecimen()` and `restartSpecimen()` pick the newest copy of a specimen from the whole store, so Try a specimen (`POST /api/specimens` with `reuse=1`) can reopen a copy that another visitor filed, or restart it: `restartSpecimen` deletes that copy's confirmations, draft, approval and export. The app sets no cookie, and `apps/web` has no `proxy.ts`.

`playwright.config.ts` already gives every browser context one shared `nx_visitor` cookie (`00000000-0000-4000-8000-0000000000e2`), so the existing e2e specs keep sharing one inbox once F29 lands.

This spec changes no duty or fee figure, no engine rule, no extraction schema, no draft rule and no approval rule. `packages/*` are not changed. No dependency is added. No screen changes its look.

## Terms
- Visitor id: a random UUID v4, lower case, in the form `xxxxxxxx-xxxx-4xxx-[89ab]xxx-xxxxxxxxxxxx`.
- Visitor cookie: the cookie `nx_visitor` that holds a visitor id.
- Valid id: a cookie value that matches the visitor id form, in any letter case. Any other value, an empty value or a missing cookie is not a valid id.
- Visitor of a request: the valid id in the request's visitor cookie, lower-cased, or none.
- Owner notice: a notice whose `visitor` column is NULL. Notices forwarded by email are owner notices, and so are rows stored before F29.
- Own notice: a notice whose `visitor` column equals the visitor of the request.
- No visitor argument: a call that leaves the visitor parameter `undefined`. It is not the same as passing `null`.

## Requirements

### R1. The visitor module
1. `apps/web/lib/visitor.ts` SHALL export `VISITOR_COOKIE = 'nx_visitor'` and `VISITOR_MAX_AGE = 31536000` (one year in seconds).
2. `parseVisitor(value)` SHALL return the lower-cased id for a valid id and `null` for anything else: `undefined`, `null`, `''`, a UUID of another version, a UUID with a bad variant, a value with spaces or quotes around it, and a value longer than 36 characters.
3. `visitorFromCookieHeader(header)` SHALL return `parseVisitor` of the first `nx_visitor` value in a `Cookie` header, or `null` for a missing header or no such cookie. Other cookies in the header SHALL not matter.
4. `visitorOf(req)` SHALL return `visitorFromCookieHeader(req.headers.get('cookie'))` for a `Request`. Route handlers use it.
5. `currentVisitor()` SHALL return the visitor of the current request in a server component or route handler, read through `cookies()` from `next/headers`, or `null`.
6. THE module SHALL do no I/O at import and SHALL import nothing from `next/headers` at module load, so the proxy and Vitest can import it.

### R2. The proxy
1. `apps/web/proxy.ts` SHALL export `function proxy(request: NextRequest)` (the Next 16 proxy) and a `config` with a `matcher`.
2. WHEN a request has no valid id, THE proxy SHALL make a new visitor id with `crypto.randomUUID()`.
3. THE proxy SHALL set that id on the request's cookies, so that the page or route the request reaches already sees it through `cookies()` and through the request's `Cookie` header. It SHALL pass the changed request headers on with `NextResponse.next({ request: { headers } })`.
4. THE proxy SHALL set the same id on the response as `nx_visitor` with `HttpOnly`, `SameSite=Lax`, `Path=/` and `Max-Age=31536000`.
5. THE cookie SHALL carry `Secure` WHEN the request is https: the first value of `x-forwarded-proto` is `https`, or, with no such header, the request URL's protocol is `https:`. Otherwise it SHALL carry no `Secure`, so it works on `http://localhost`.
6. WHEN a request has a valid id, THE proxy SHALL leave the request as it is and the response SHALL carry no `Set-Cookie` for `nx_visitor`.
7. A cookie value that is not a valid id SHALL count as missing (R2.2), and the new id SHALL replace it on the request and in the browser.
8. THE matcher SHALL cover every page and every API route, including `/`, `/notices/{id}`, `/api/notices` and `/api/specimens`. It SHALL skip `/_next/static`, `/_next/image`, `/favicon.ico` and any path with a dot (static files).
9. THE proxy SHALL do nothing else: no redirect, no rewrite, no other header, and no access to the store.

### R3. The store
1. THE `notices` table SHALL have a nullable `visitor TEXT` column.
2. `migrate()` in `apps/web/lib/db.ts` SHALL add the column to a store made before F29 with `ALTER TABLE notices ADD COLUMN visitor TEXT` WHEN `PRAGMA table_info(notices)` has no `visitor` column.
3. THE migration SHALL keep every row and every value of a store made before F29. Old rows get `visitor` NULL, so they are owner notices.
4. `migrate()` SHALL be idempotent: running it again on a migrated store changes nothing and throws nothing.
5. `migrate()` SHALL create the index `notices_visitor` on `notices(visitor)` with `IF NOT EXISTS`, after the column exists.
6. A store made after F29 SHALL have the column from its `CREATE TABLE`.

### R4. Filing a notice
1. `fileNotice(input)` SHALL take an optional `visitor?: string | null` and store it in the `visitor` column. With no visitor argument, or `null`, it SHALL store NULL.
2. `fileSpecimen(id?, visitor?)` SHALL pass `visitor` to `fileNotice`.
3. `POST /api/notices` (an upload) SHALL store `visitorOf(req)` on the notice it files.
4. `POST /api/specimens` SHALL store `visitorOf(req)` on the specimen it files.
5. `POST /api/inbound` (a forwarded email) SHALL store NULL on every notice it files, whatever cookie the request carries. Its code is not changed: it calls `fileNotice` with no visitor argument.
6. `seedSpecimens()` SHALL file owner notices, as today.

### R5. The inbox list
1. `listNotices(visitor?)` SHALL return, for a visitor id, only the notices whose `visitor` equals it, plus every owner notice, newest first as today.
2. `listNotices(null)` SHALL return only owner notices.
3. `listNotices()` with no visitor argument SHALL return every notice, as today.
4. THE inbox (`apps/web/app/page.tsx`) SHALL list `listNotices(await currentVisitor())`. A visitor SHALL never see another visitor's notice in the list.
5. THE inbox's empty state, its total at stake and its caption SHALL be computed from that list, so a visitor whose list is empty sees the empty inbox even when other visitors have notices.

### R6. Try a specimen
1. `filedSpecimen(id?, visitor?)` and `restartSpecimen(id?, visitor?)` SHALL, for a visitor id, consider only specimen copies whose `visitor` equals it. With `null` they SHALL consider only copies with `visitor` NULL. With no visitor argument they SHALL consider every copy, as today.
2. `POST /api/specimens` with `reuse=1` SHALL pass `visitorOf(req)` to both.
3. WHEN visitor B has no copy of the specimen, Try a specimen with `reuse=1` SHALL file a new copy for B, even WHEN visitor A has one.
4. Try a specimen by visitor B SHALL never return, reopen, reset or change a copy that visitor A filed: A's notice row, confirmations, draft, approval and export stay as they were.
5. Try a specimen SHALL never reopen or reset an owner notice for a visitor.
6. THE `open=1` answer (F28, R10) SHALL not change: it opens the visitor's own notice.

### R7. What stays reachable
1. A notice's own page (`/notices/{id}`), its Exorcise page and its API routes (`/api/notices/{id}` and below, `/api/drafts/...`) SHALL stay reachable by their link from any browser, as today. The id is a random UUID.
2. ONLY the inbox list (R5) and the specimen reuse (R6) are scoped to the visitor.
3. THE approval gate SHALL not change. The visitor id is not an approval and is not part of the draft hash.

### R8. Calls with no visitor
1. `listNotices()`, `fileNotice({ bytes, filename, source })`, `fileSpecimen()`, `fileSpecimen(id)`, `filedSpecimen()`, `restartSpecimen()` and `seedSpecimens()` SHALL keep their behaviour of today when called with no visitor argument: no filter, and NULL stored.
2. A route request with no valid id (only possible when the proxy did not run, as in the Vitest route tests) SHALL behave as a request whose visitor is `null`: it stores NULL and reuses only copies with NULL.
3. THE existing unit and integration tests SHALL pass unchanged.

### R9. Privacy
1. THE visitor id SHALL be random and SHALL carry no data about the visitor. The app SHALL not log it.
2. THE cookie SHALL be httpOnly, so page scripts cannot read it.
3. THE visitor id SHALL be used only to filter the list and the specimen reuse. It is not authentication.

### R10. Boundaries
1. THE code SHALL change only these files: `apps/web/proxy.ts`, `apps/web/lib/visitor.ts`, `apps/web/lib/db.ts`, `apps/web/lib/intake.ts`, `apps/web/app/page.tsx`, `apps/web/app/api/specimens/route.ts` and `apps/web/app/api/notices/route.ts`.
2. THE tests SHALL be only these files: `apps/web/lib/visitor.test.ts`, `apps/web/lib/visitor-inbox.test.ts` and `e2e/visitor-inbox.spec.ts`.
3. `apps/web/app/api/inbound/route.ts` SHALL not change (R4.5).

### R11. Tests and wiring
1. EVERY task writes its named test first and sees it fail.
2. THE e2e test SHALL call `test.use({ storageState: { cookies: [], origins: [] } })` at the top, so its browser contexts start with no visitor cookie, and SHALL fail on any console error or `pageerror`.
3. EXISTING tests whose expectations F29 changes SHALL be updated by a human (task 7). No agent edits an existing test.
4. `bun run test`, `bun run typecheck` and `bun run e2e` SHALL pass once task 7 is done.

## Out of scope
- Accounts, sign-in, or any access check on a notice's own page.
- Moving notices between visitors, or claiming an owner notice.
- Deleting old visitors' notices or files.
- A visitor id for forwarded email.
- Sliding expiry: the cookie is set once and not refreshed.

## Open questions
- Owner notices are listed in every inbox, as asked. On the hosted app the forwarding address is hidden and the store starts empty on each deploy, so no owner notice is there. On a local store made before F29, every old row becomes an owner notice and every browser lists it. Assumed acceptable: a local store has one user.
- A route request with no valid id is treated as visitor `null` (R8.2), so the existing route tests, which send no cookie, keep passing. On a running server the proxy gives every matched request an id first, so this case does not reach the routes there. The matcher check in task 2 guards that.
- `currentVisitor()` reads `cookies()`, which works only inside a request. Route handlers use `visitorOf(req)` instead, so the Vitest route tests can pass a `Cookie` header.
- The test that the proxy passes the id on to the request reads `x-middleware-request-cookie` on the response. That is the header Next 16 uses to rewrite the request's cookies. If a later Next renames it, that one check changes.
