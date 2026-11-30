/**
 * Learner documents: validated aggregates (academic workspace, chapter mastery) persisted
 * with a server-managed revision (T-ELOS-003, ADR-0008). Framework-independent.
 *
 * SQLite is the authority. The browser keeps a cache (localStorage) so the app stays usable
 * when the database is unavailable; `planSync` decides, deterministically, how the cache and
 * the server reconcile. A conflict never silently discards data: the server version wins and
 * the local copy is preserved for the learner.
 */

export type StoredDocument = Readonly<{ key: string; schemaVersion: number; revision: number; payload: string; updatedAt: string }>;

export type WriteResult =
  | Readonly<{ status: "WRITTEN"; document: StoredDocument }>
  | Readonly<{ status: "CONFLICT"; current: StoredDocument | null }>;

/** Storage port. `put` succeeds only when the stored revision equals `expectedRevision` (0 = absent). */
export interface LearnerDocumentRepository {
  get(learnerId: string, key: string): Promise<StoredDocument | null>;
  put(learnerId: string, key: string, input: { expectedRevision: number; schemaVersion: number; payload: string }): Promise<WriteResult>;
  history(learnerId: string, key: string): Promise<readonly Readonly<{ revision: number; schemaVersion: number; createdAt: string }>[]>;
}

export const HISTORY_RETENTION = 50;
export const MAX_PAYLOAD_BYTES = 5_000_000;

/** Revisions to delete so that only the `keep` most recent remain. */
export function revisionsToPrune(revisions: readonly number[], keep = HISTORY_RETENTION): number[] {
  return [...revisions].sort((a, b) => b - a).slice(keep);
}

// ---------------------------------------------------------------------------
// Browser cache ↔ server reconciliation
// ---------------------------------------------------------------------------

/** What the browser remembers about its last exchange with the server, per document. */
export type SyncMeta = Readonly<{
  /** Server revision the cached payload corresponds to; null when never synchronised. */
  serverRevision: number | null;
  /** True when the cache was changed and not yet accepted by the server. */
  dirty: boolean;
}>;

export type ServerView =
  | Readonly<{ status: "UNAVAILABLE" }>
  | Readonly<{ status: "EMPTY" }>
  | Readonly<{ status: "PRESENT"; revision: number; payload: string }>;

export type SyncAction =
  | Readonly<{ type: "OFFLINE" }>
  | Readonly<{ type: "NOOP" }>
  | Readonly<{ type: "PULL"; revision: number; payload: string }>
  | Readonly<{ type: "PUSH"; expectedRevision: number }>
  /** Server wins; the local copy must be preserved before the cache is replaced. */
  | Readonly<{ type: "CONFLICT_KEEP_SERVER"; revision: number; payload: string }>;

/** Same JSON content regardless of key order or whitespace. */
export function samePayload(left: string, right: string): boolean {
  const canonical = (text: string) => {
    try {
      return JSON.stringify(sortKeys(JSON.parse(text)));
    } catch {
      return text;
    }
  };
  return canonical(left) === canonical(right);
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((key) => [key, sortKeys((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

export function planSync(meta: SyncMeta | null, local: string | null, server: ServerView): SyncAction {
  if (server.status === "UNAVAILABLE") return { type: "OFFLINE" };
  if (server.status === "EMPTY") {
    // First use of the database: the browser's data becomes the first revision.
    return local === null ? { type: "NOOP" } : { type: "PUSH", expectedRevision: 0 };
  }
  if (local === null) return { type: "PULL", revision: server.revision, payload: server.payload };
  if (meta === null || meta.serverRevision === null) {
    // This browser never synchronised but has data while the server has data too.
    return samePayload(local, server.payload)
      ? { type: "PULL", revision: server.revision, payload: server.payload }
      : { type: "CONFLICT_KEEP_SERVER", revision: server.revision, payload: server.payload };
  }
  if (!meta.dirty) {
    return server.revision === meta.serverRevision ? { type: "NOOP" } : { type: "PULL", revision: server.revision, payload: server.payload };
  }
  // Local changes pending: push only if nobody else wrote since our last sync.
  return server.revision === meta.serverRevision
    ? { type: "PUSH", expectedRevision: meta.serverRevision }
    : { type: "CONFLICT_KEEP_SERVER", revision: server.revision, payload: server.payload };
}
