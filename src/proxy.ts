import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifyToken } from "@/lib/auth";

// Sends signed-out visitors straight to /login. Pages and Server Actions
// still check the session themselves; this only avoids a flash of the page.
export function proxy(request: NextRequest) {
  if (verifyToken(request.cookies.get(COOKIE)?.value)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/", "/raffles/:path*", "/draw/:path*"],
};
