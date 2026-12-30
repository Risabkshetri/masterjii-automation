import { NextResponse, type NextRequest } from "next/server";

// The tunnel makes the app public, so /admin (conversations, usernames, costs) and the Studio API (which spends
// money and posts to Instagram) only open on localhost,
// or with ?key=<ADMIN_KEY> once (that sets a cookie). Without ADMIN_KEY it is localhost-only.
const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export function proxy(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").replace(/:\d+$/, "");
  if (LOCAL.has(host)) return NextResponse.next();
  const key = process.env.ADMIN_KEY;
  if (key && req.cookies.get("admin_key")?.value === key) return NextResponse.next();
  if (key && req.nextUrl.searchParams.get("key") === key) {
    const url = req.nextUrl.clone();
    url.searchParams.delete("key");
    const res = NextResponse.redirect(url);
    res.cookies.set("admin_key", key, { httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    return res;
  }
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return new NextResponse("Not found", { status: 404 });
}

export const config = { matcher: ["/admin", "/admin/:path*", "/api/studio", "/api/studio/:path*"] };
