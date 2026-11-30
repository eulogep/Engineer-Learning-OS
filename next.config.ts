import type { NextConfig } from "next";

export type CspOptions = Readonly<{
  /** `next dev` needs eval for React Refresh. */
  development: boolean;
  /** Origin of the optional Supabase remote sync (NEXT_PUBLIC_SUPABASE_URL), if configured. */
  supabaseUrl?: string | undefined;
  /** Served over HTTPS (Vercel): mixed content is upgraded. Never on local http. */
  https: boolean;
  /**
   * Policy for bundled worker scripts (/_next/static). A dedicated worker enforces the CSP of
   * its own script response, whereas a classic script loaded by a page ignores it; so this
   * only affects workers. It adds JavaScript eval because the ONNX/Whisper runtime (Emscripten
   * embind) may build functions at run time. Workers have no DOM and keep the same connect-src.
   */
  bundledWorkers?: boolean;
}>;

/**
 * Content Security Policy (MASTER PROMPT §28–29, ADR-0010), without nonces so pages stay
 * static (fast, cacheable offline by the PWA). Inline scripts must stay allowed because the
 * App Router injects them; everything else is locked to this origin:
 *
 * - scripts, styles, workers, fonts and manifest: same origin only (no third-party code);
 * - WebAssembly compilation allowed for the local ONNX/Whisper runtime ('wasm-unsafe-eval'),
 *   JavaScript eval forbidden outside development;
 * - connect-src: same origin, the Hugging Face Hub (Whisper model, downloaded only when the
 *   learner starts local transcription) and the configured Supabase project — nothing else,
 *   so even an injected script cannot send data to a third-party host;
 * - blob:/data: only where the app creates them (recorded audio, downloads, images).
 */
export function buildContentSecurityPolicy(options: CspOptions): string {
  let supabase: string | null = null;
  try {
    supabase = options.supabaseUrl ? new URL(options.supabaseUrl).origin : null;
  } catch {
    supabase = null;
  }
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", ...(options.development || options.bundledWorkers ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:"],
    "media-src": ["'self'", "blob:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", "https://huggingface.co", "https://*.huggingface.co", "https://*.hf.co", ...(supabase ? [supabase] : [])],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (options.https) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

/** Security headers applied to every route (MASTER PROMPT §28, ADR-0007, ADR-0010). */
export function securityHeaders(options: CspOptions) {
  return [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(options) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    // Microphone stays available to the app itself (technical English recording, local speech).
    { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)" },
  ] as const;
}

const environment = {
  development: process.env.NODE_ENV === "development",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  https: Boolean(process.env.VERCEL),
};
export const SECURITY_HEADERS = securityHeaders(environment);
export const BUNDLED_WORKER_HEADERS = securityHeaders({ ...environment, bundledWorkers: true });

/** Two disjoint rules, so a response never carries two CSPs (browsers enforce both). */
export const HEADER_RULES = [
  { source: "/((?!_next/static/).*)", headers: SECURITY_HEADERS.map((header) => ({ ...header })) },
  { source: "/_next/static/:path*", headers: BUNDLED_WORKER_HEADERS.map((header) => ({ ...header })) },
];

const nextConfig: NextConfig = {
  output: process.env.VERCEL ? undefined : "standalone",
  allowedDevOrigins: ["127.0.0.1"],
  reactStrictMode: false,
  async headers() {
    return HEADER_RULES;
  },
};

export default nextConfig;
