import { z } from "zod";

/**
 * Zod 4 probes `Function("")` to enable a JIT fast path. Under the Content Security Policy
 * (no JavaScript eval, ADR-0010) that probe fails safely but is reported as a CSP violation.
 * Jitless mode skips the probe; validation results are identical. Imported first by the app
 * shell so it runs before any schema is parsed in the browser.
 */
z.config({ jitless: true });
