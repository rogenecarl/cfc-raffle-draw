import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifyToken } from "@/lib/auth";

// Sends signed-out visitors from /admin straight to the login page.
// Pages and Server Actions still check the session themselves.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const signedIn = verifyToken(request.cookies.get(COOKIE)?.value);
  if (pathname === "/admin/login") {
    return signedIn ? NextResponse.redirect(new URL("/admin", request.url)) : NextResponse.next();
  }
  if (signedIn) return NextResponse.next();
  return NextResponse.redirect(new URL("/admin/login", request.url));
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
