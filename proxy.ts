import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, isValidToken } from "@/lib/auth";
import { publicSlugs } from "@/lib/public-slugs.generated";

/**
 * Password gate for production. Everything is private except:
 * - /login and /api/auth (excluded by the matcher)
 * - /p/<slug> and /share/<slug>/... (excluded; the page itself 404s unless the slug is public)
 * - /api/<slug>/... for public prototypes, so a public prototype's own API keeps working
 */
export async function proxy(request: NextRequest) {
  if (process.env.NODE_ENV !== "production") return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const apiSlug = pathname.match(/^\/api\/([^/]+)/)?.[1];
  if (apiSlug && publicSlugs.includes(apiSlug)) return NextResponse.next();

  if (await isValidToken(request.cookies.get(AUTH_COOKIE)?.value)) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/((?!login$|api/auth$|p/|share/|_next/static|_next/image|favicon\\.ico$|robots\\.txt$).*)",
  ],
};
