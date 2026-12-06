import { NextResponse } from "next/server";
import { AUTH_COOKIE, AUTH_MAX_AGE, authToken, safeEqual } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const password = process.env.SITE_PASSWORD;
    if (!password) {
      return NextResponse.json(
        { error: "SITE_PASSWORD is not set on the server." },
        { status: 500 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    const attempt =
      body && typeof body === "object" && "password" in body ? String(body.password) : "";

    const [expected, given] = await Promise.all([authToken(password), authToken(attempt)]);
    if (!safeEqual(expected, given)) {
      return NextResponse.json({ error: "Wrong password." }, { status: 401 });
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set(AUTH_COOKIE, expected, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: AUTH_MAX_AGE,
    });
    return response;
  } catch (error) {
    console.error("auth: login failed", error);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(AUTH_COOKIE);
  return response;
}
