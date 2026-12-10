import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "./lib/session-cookies";

export function middleware(req: NextRequest) {
  if (req.cookies.has(ACCESS_COOKIE) || req.cookies.has(REFRESH_COOKIE))
    return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/app/:path*"] };
