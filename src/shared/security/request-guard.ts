/**
 * API request guard (MASTER PROMPT §28; ADR-0002 "session locale / origine valide").
 *
 * Framework-independent policy used by `src/proxy.ts`:
 *
 * 1. Host allowlist on every /api request. Blocks DNS rebinding, where a malicious page
 *    resolves its own domain to 127.0.0.1 so that the browser treats requests to the local
 *    server as same-origin.
 * 2. Cross-site protection on state-changing methods: a browser always sends `Origin` on a
 *    cross-origin POST/PUT/PATCH/DELETE, so the origin must be exactly the server's own; a
 *    `Sec-Fetch-Site: cross-site` request is refused as well. Requests without `Origin` and
 *    without `Sec-Fetch-Site` do not come from a web page (local scripts, tests) and cannot be
 *    CSRF, so they are allowed once the host is valid.
 */

export const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export type GuardRequest = Readonly<{
  method: string;
  /** Value of the Host header, e.g. "127.0.0.1:3000". */
  host: string | null;
  origin: string | null;
  secFetchSite: string | null;
}>;

export type GuardRefusal = Readonly<{ code: "HOST_NOT_ALLOWED" | "CROSS_SITE_REQUEST" | "ORIGIN_MISMATCH"; message: string }>;

/** Hostname without port; IPv6 literals keep their brackets. Null when malformed. */
export function hostnameOf(host: string): string | null {
  const value = host.trim().toLowerCase();
  if (!value) return null;
  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    return end > 0 ? value.slice(0, end + 1) : null;
  }
  const hostname = value.split(/[:/]/)[0];
  return /^[a-z0-9.-]+$/.test(hostname) ? hostname : null;
}

/**
 * Hosts allowed besides loopback: `ELOS_ALLOWED_HOSTS` (comma separated hostnames) and, on
 * Vercel, the deployment hostnames the platform provides.
 */
export function allowedHostsFromEnv(env: Readonly<Record<string, string | undefined>>): Set<string> {
  const hosts = new Set(LOOPBACK_HOSTS);
  const values = [...(env.ELOS_ALLOWED_HOSTS ?? "").split(","), env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL];
  for (const value of values) {
    const hostname = value ? hostnameOf(value.trim().replace(/^https?:\/\//i, "")) : null;
    if (hostname) hosts.add(hostname);
  }
  return hosts;
}

export function apiRequestRefusal(request: GuardRequest, allowedHosts: ReadonlySet<string>): GuardRefusal | null {
  const hostname = request.host ? hostnameOf(request.host) : null;
  if (!hostname || !allowedHosts.has(hostname)) {
    return { code: "HOST_NOT_ALLOWED", message: "Hôte non autorisé pour l'API locale." };
  }
  if (SAFE_METHODS.has(request.method.toUpperCase())) return null;

  if (request.secFetchSite?.toLowerCase() === "cross-site") {
    return { code: "CROSS_SITE_REQUEST", message: "Requête intersite refusée." };
  }
  if (request.origin !== null) {
    // Host comparison only: behind a TLS-terminating proxy the scheme seen by the server can
    // differ from the browser's. A third-party page cannot forge an Origin carrying our host
    // (DNS rebinding is stopped by the host allowlist above). "null" origins are refused.
    let originHost: string | null = null;
    try {
      const url = new URL(request.origin);
      originHost = url.protocol === "http:" || url.protocol === "https:" ? url.host.toLowerCase() : null;
    } catch {
      originHost = null;
    }
    if (originHost !== request.host!.trim().toLowerCase()) {
      return { code: "ORIGIN_MISMATCH", message: "Origine de la requête non autorisée." };
    }
  }
  return null;
}
