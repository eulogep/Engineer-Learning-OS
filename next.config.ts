import type { NextConfig } from "next";

/**
 * Security headers applied to every route (MASTER PROMPT §28).
 *
 * The CSP is intentionally limited to directives that cannot break rendering: framing,
 * <base>, plugins and form targets. A full script/style CSP needs per-request nonces (which
 * would force dynamic rendering of today's static pages) and must allow pdf.js workers, the
 * service worker and the ONNX/WebAssembly runtime; it is tracked separately (see
 * docs/audit/SECURITY_GAP_ANALYSIS.md, S2).
 */
export const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Microphone stays available to the app itself (technical English recording, local speech).
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)" },
] as const;

const nextConfig: NextConfig = {
  output: process.env.VERCEL ? undefined : "standalone",
  allowedDevOrigins: ["127.0.0.1"],
  reactStrictMode: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS.map((header) => ({ ...header })) }];
  },
};

export default nextConfig;
