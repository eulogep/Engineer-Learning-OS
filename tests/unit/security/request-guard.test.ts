import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allowedHostsFromEnv, apiRequestRefusal, hostnameOf, type GuardRequest } from "../../../src/shared/security/request-guard.ts";
import nextConfig, { SECURITY_HEADERS } from "../../../next.config.ts";

const local = allowedHostsFromEnv({});
const request = (override: Partial<GuardRequest>): GuardRequest => ({ method: "POST", host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000", secFetchSite: "same-origin", ...override });
const refusal = (override: Partial<GuardRequest>, hosts = local) => apiRequestRefusal(request(override), hosts)?.code ?? null;

describe("API request guard — host allowlist (DNS rebinding)", () => {
  it("parses hostnames, ports and IPv6 literals", () => {
    assert.equal(hostnameOf("127.0.0.1:3000"), "127.0.0.1");
    assert.equal(hostnameOf("LOCALHOST"), "localhost");
    assert.equal(hostnameOf("[::1]:3000"), "[::1]");
    assert.equal(hostnameOf("bad host"), null);
    assert.equal(hostnameOf("study.example.org/path"), "study.example.org");
    assert.equal(hostnameOf(""), null);
  });

  it("accepts loopback hosts only by default, for every method", () => {
    for (const host of ["127.0.0.1:3000", "localhost:3000", "[::1]:3000"]) assert.equal(refusal({ method: "GET", host, origin: null }), null);
    assert.equal(refusal({ method: "GET", host: "attacker.example", origin: null }), "HOST_NOT_ALLOWED");
    assert.equal(refusal({ method: "GET", host: null, origin: null }), "HOST_NOT_ALLOWED");
    // A rebinding page is same-origin from the browser's point of view: Origin equals Host.
    assert.equal(refusal({ host: "rebind.attacker.example:3000", origin: "http://rebind.attacker.example:3000" }), "HOST_NOT_ALLOWED");
  });

  it("adds configured and Vercel deployment hosts", () => {
    const hosts = allowedHostsFromEnv({ ELOS_ALLOWED_HOSTS: "elos.lan, https://study.example.org", VERCEL_URL: "elos-abc123.vercel.app" });
    assert.ok(hosts.has("elos.lan") && hosts.has("study.example.org") && hosts.has("elos-abc123.vercel.app") && hosts.has("localhost"));
    assert.equal(refusal({ host: "elos-abc123.vercel.app", origin: "https://elos-abc123.vercel.app" }, hosts), null);
    assert.equal(hosts.has("https"), false, "a URL scheme is never taken for a hostname");
  });
});

describe("API request guard — cross-site protection", () => {
  it("lets safe methods through without checking the origin", () => {
    assert.equal(refusal({ method: "GET", origin: "https://attacker.example", secFetchSite: "cross-site" }), null);
    assert.equal(refusal({ method: "HEAD", origin: null, secFetchSite: null }), null);
  });

  it("accepts a same-origin state change", () => {
    assert.equal(refusal({}), null);
    assert.equal(refusal({ method: "patch" }), null);
  });

  it("refuses cross-origin and cross-site state changes", () => {
    assert.equal(refusal({ origin: "https://attacker.example", secFetchSite: null }), "ORIGIN_MISMATCH");
    assert.equal(refusal({ origin: "http://127.0.0.1:4000", secFetchSite: null }), "ORIGIN_MISMATCH");
    assert.equal(refusal({ origin: "null", secFetchSite: null }), "ORIGIN_MISMATCH");
    assert.equal(refusal({ origin: "file:///tmp/page.html", secFetchSite: null }), "ORIGIN_MISMATCH");
    assert.equal(refusal({ method: "DELETE", secFetchSite: "cross-site" }), "CROSS_SITE_REQUEST");
  });

  it("compares the origin host, not the scheme (TLS-terminating proxies)", () => {
    assert.equal(refusal({ host: "127.0.0.1:3000", origin: "https://127.0.0.1:3000" }), null);
  });

  it("allows non-browser clients (no Origin, no Sec-Fetch-Site) on an allowed host", () => {
    assert.equal(refusal({ origin: null, secFetchSite: null }), null);
  });
});

describe("security headers", () => {
  it("are applied to every route", async () => {
    const rules = await nextConfig.headers!();
    assert.deepEqual(rules.map((rule) => rule.source), ["/((?!_next/static/).*)", "/_next/static/:path*"]);
    const keys = rules[0].headers.map((header) => header.key);
    for (const key of ["Content-Security-Policy", "X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy"]) assert.ok(keys.includes(key), key);
  });

  it("forbid framing and plugins, and keep the microphone for the app only", () => {
    const value = (key: string) => SECURITY_HEADERS.find((header) => header.key === key)?.value ?? "";
    assert.match(value("Content-Security-Policy"), /frame-ancestors 'none'/);
    assert.match(value("Content-Security-Policy"), /object-src 'none'/);
    assert.equal(value("X-Frame-Options"), "DENY");
    assert.match(value("Permissions-Policy"), /microphone=\(self\)/);
    assert.match(value("Permissions-Policy"), /camera=\(\)/);
  });
});
