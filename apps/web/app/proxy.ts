import { NextResponse, type NextRequest } from "next/server";

import { TOKEN_COOKIE } from "@/lib/constants";

// Fast, optimistic check: no cookie = no point rendering anything.
// It does NOT prove the token is valid; the layout verifies that with the backend.
export function proxy(request: NextRequest) {
  if (!request.cookies.has(TOKEN_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

// Only guard the dashboard. /login must stay reachable, or we'd redirect forever.
export const config = {
  matcher: ["/dashboard/:path*"],
};