// Middleware: CSP con nonce (SEC-05) + gate de sesión (presencia de cookie).
// La VERIFICACIÓN real de sesión ocurre en cada Route Handler/Server Action
// (auth.api.getSession) — aquí solo se evita navegar a zonas protegidas sin
// cookie, de forma barata y en el edge.
import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "better-auth.session_token";

export function middleware(request: NextRequest): NextResponse {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");

  // CSP estricta (SECURITY.md SEC-05). 'unsafe-inline' solo para estilos:
  // Next.js inyecta estilos inline; los scripts van por nonce + strict-dynamic.
  const csp = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data:`,
    `connect-src 'self' https://api.pwnedpasswords.com`, // HIBP k-anonymity (Fase 3)
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  const { pathname } = request.nextUrl;
  const hasSessionCookie = request.cookies.has(SESSION_COOKIE);

  if (pathname.startsWith("/dashboard") && !hasSessionCookie) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  if ((pathname === "/login" || pathname === "/unlock") && !hasSessionCookie && pathname === "/login") {
    // login es accesible sin cookie; el gate real es /dashboard → /unlock lo maneja el cliente
  }

  return response;
}

export const config = {
  matcher: [
    // Todo excepto assets estáticos
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
