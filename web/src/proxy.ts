import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { localeFromAcceptLanguage } from "@/lib/locale-preference";
import { fetchWithTimeout } from "@/lib/supabase/fetch";

export async function proxy(request: NextRequest) {
  const localeMatch = request.nextUrl.pathname.match(/^\/(en|tr|es)(?=\/|$)/);
  const routeLocale = localeMatch?.[1] as "en" | "tr" | "es" | undefined;
  const storedLocale = request.cookies.get("site-locale")?.value;
  const locale = routeLocale
    ?? (storedLocale === "tr" || storedLocale === "en" || storedLocale === "es"
      ? storedLocale
      : localeFromAcceptLanguage(request.headers.get("accept-language")));
  const requestHeaders = new Headers(request.headers);
  if (locale) requestHeaders.set("x-site-locale", locale);

  const isPageRequest = request.method === "GET"
    && !request.nextUrl.pathname.startsWith("/api/")
    && !request.nextUrl.pathname.startsWith("/auth/")
    && request.headers.get("accept")?.includes("text/html");
  if (!routeLocale && locale !== "en" && isPageRequest) {
    const target = request.nextUrl.clone();
    target.pathname = request.nextUrl.pathname === "/" ? `/${locale}` : `/${locale}${request.nextUrl.pathname}`;
    return NextResponse.redirect(target, 307);
  }

  const responseRequest = { request: { headers: requestHeaders } };
  const nextResponse = () => {
    if (!routeLocale) {
      const response = NextResponse.next(responseRequest);
      if (isPageRequest && (locale === "en" || locale === "tr" || locale === "es")) {
        response.cookies.set("site-locale", locale, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 60 * 60 * 24 * 365,
        });
      }
      return response;
    }
    const destination = request.nextUrl.clone();
    destination.pathname = request.nextUrl.pathname.replace(/^\/(en|tr|es)(?=\/|$)/, "") || "/";
    const response = NextResponse.rewrite(destination, responseRequest);
    response.cookies.set("site-locale", routeLocale, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return response;
  };

  const hasAuthCookie = request.cookies.getAll().some(({ name }) => name.startsWith("sb-"));
  const needsSessionRefresh = [
    "/admin",
    "/discussions/new",
    "/library",
    "/login",
    "/models/",
    "/profile",
    "/write",
  ].some((path) => request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(`${path}/`));
  if (!hasAuthCookie || !needsSessionRefresh) return nextResponse();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) return nextResponse();

  let response = nextResponse();
  const supabase = createServerClient(url, key, {
    db: { timeout: 2_500, retry: false },
    global: { fetch: fetchWithTimeout },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = nextResponse();
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|opengraph-image|twitter-image|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};