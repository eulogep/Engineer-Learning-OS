import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildContentSecurityPolicy, securityHeaders } from "../../../next.config.ts";

const parse = (policy: string) =>
  Object.fromEntries(policy.split(";").map((part) => part.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));

describe("Content Security Policy", () => {
  const production = parse(buildContentSecurityPolicy({ development: false, https: false }));

  it("locks every resource type to this origin by default", () => {
    assert.deepEqual(production["default-src"], ["'self'"]);
    for (const directive of ["script-src", "style-src", "worker-src", "font-src", "img-src", "media-src", "manifest-src"]) {
      assert.ok(production[directive].includes("'self'"), directive);
      assert.equal(production[directive].some((value: string) => value.startsWith("http") || value === "*"), false, `${directive} allows no remote origin`);
    }
    assert.deepEqual(production["object-src"], ["'none'"]);
    assert.deepEqual(production["frame-ancestors"], ["'none'"]);
    assert.deepEqual(production["base-uri"], ["'self'"]);
    assert.deepEqual(production["form-action"], ["'self'"]);
  });

  it("allows WebAssembly but not JavaScript eval in production", () => {
    assert.ok(production["script-src"].includes("'wasm-unsafe-eval'"));
    assert.equal(production["script-src"].includes("'unsafe-eval'"), false);
    const development = parse(buildContentSecurityPolicy({ development: true, https: false }));
    assert.ok(development["script-src"].includes("'unsafe-eval'"), "React Refresh needs eval in next dev");
  });

  it("only connects to this origin, the Hugging Face Hub and the configured Supabase project", () => {
    assert.deepEqual(production["connect-src"], ["'self'", "https://huggingface.co", "https://*.huggingface.co", "https://*.hf.co"]);
    const withSupabase = parse(buildContentSecurityPolicy({ development: false, https: false, supabaseUrl: "https://abcd.supabase.co/rest/v1/" }));
    assert.ok(withSupabase["connect-src"].includes("https://abcd.supabase.co"));
    const invalid = parse(buildContentSecurityPolicy({ development: false, https: false, supabaseUrl: "not a url" }));
    assert.equal(invalid["connect-src"].length, 4, "an invalid URL adds nothing");
  });

  it("upgrades insecure requests only when served over HTTPS", () => {
    assert.equal("upgrade-insecure-requests" in production, false, "local http must keep working");
    assert.ok("upgrade-insecure-requests" in parse(buildContentSecurityPolicy({ development: false, https: true })));
  });

  it("adds eval only in the policy of bundled worker scripts, with the same connect-src", () => {
    const workers = parse(buildContentSecurityPolicy({ development: false, https: false, bundledWorkers: true }));
    assert.ok(workers["script-src"].includes("'unsafe-eval'"));
    assert.deepEqual(workers["connect-src"], production["connect-src"]);
    assert.deepEqual(workers["default-src"], ["'self'"]);
  });

  it("is sent with the other security headers", () => {
    const keys = securityHeaders({ development: false, https: false }).map((header) => header.key);
    assert.deepEqual(keys, ["Content-Security-Policy", "X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy", "Cross-Origin-Opener-Policy", "Permissions-Policy"]);
  });
});
