import { NextResponse, type NextRequest } from "next/server";
import { allowedHostsFromEnv, apiRequestRefusal } from "./shared/security/request-guard";

const allowedHosts = allowedHostsFromEnv(process.env);

/**
 * Guards every API route (host allowlist + cross-site protection on state-changing methods).
 * The policy itself lives in src/shared/security/request-guard.ts and is unit-tested there.
 */
export function proxy(request: NextRequest) {
  const refusal = apiRequestRefusal(
    {
      method: request.method,
      host: request.headers.get("host"),
      origin: request.headers.get("origin"),
      secFetchSite: request.headers.get("sec-fetch-site"),
    },
    allowedHosts,
  );
  if (refusal) {
    return NextResponse.json({ error: refusal.message, code: refusal.code }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
