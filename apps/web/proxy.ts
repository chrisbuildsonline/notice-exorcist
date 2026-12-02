import { type NextRequest, NextResponse } from 'next/server';
import { parseVisitor, VISITOR_COOKIE, VISITOR_MAX_AGE } from './lib/visitor';

// F29: gives each browser a visitor id. A request with a valid id passes as it is. Otherwise a new id is set on the
// request, so the page or route it reaches already sees it, and on the response as an httpOnly cookie.

/** https at the client: the first x-forwarded-proto wins (Render ends TLS in front of the app), else the URL. */
const isHttps = (request: NextRequest) => {
  const forwarded = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  return forwarded ? forwarded === 'https' : request.nextUrl.protocol === 'https:';
};

export function proxy(request: NextRequest) {
  if (parseVisitor(request.cookies.get(VISITOR_COOKIE)?.value)) return NextResponse.next();
  const id = crypto.randomUUID();
  // Rewrites the request's Cookie header: a bad value is replaced, other cookies are kept.
  request.cookies.set(VISITOR_COOKIE, id);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(VISITOR_COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isHttps(request),
    maxAge: VISITOR_MAX_AGE,
  });
  return response;
}

// Every page and API route; not Next's static files, the favicon, or any path with a dot.
export const config = { matcher: ['/((?!_next/static|_next/image|favicon\\.ico|.*\\..*).*)'] };
