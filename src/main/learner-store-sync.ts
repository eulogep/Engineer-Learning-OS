/**
 * Browser side of ADR-0008: reconciles the localStorage cache of each learner document with
 * the SQLite database through /api/learner-store/[key]. Dependencies are injected so the
 * whole flow is testable without a browser.
 */
import { planSync, type ServerView, type SyncMeta } from "../modules/learner-store/core.ts";
import { LEARNER_DOCUMENTS, LEARNER_DOCUMENTS_CHANGED_EVENT, type LearnerDocumentKind } from "./learner-documents.ts";

export type SyncStatus = "SYNCED" | "PENDING" | "OFFLINE" | "CONFLICT_RESOLVED" | "REJECTED";

export type StoredSyncMeta = SyncMeta &
  Readonly<{
    status: SyncStatus;
    lastSyncedAt: string | null;
    /** localStorage key holding the local copy preserved during the last conflict. */
    conflictBackupKey: string | null;
    message: string | null;
  }>;

export type SyncDeps = Readonly<{
  storage: Pick<Storage, "getItem" | "setItem">;
  fetch: (input: string, init?: RequestInit) => Promise<Pick<Response, "status" | "json">>;
  now: () => Date;
  /** Notifies views that a cached document was replaced. */
  announce: (eventName: string) => void;
}>;

export const syncMetaKey = (kind: LearnerDocumentKind) => `${kind.storageKey}:sync`;

export function readSyncMeta(storage: Pick<Storage, "getItem">, kind: LearnerDocumentKind): StoredSyncMeta | null {
  try {
    const value = JSON.parse(storage.getItem(syncMetaKey(kind)) ?? "null");
    return value && typeof value === "object" && typeof value.dirty === "boolean" ? (value as StoredSyncMeta) : null;
  } catch {
    return null;
  }
}

function writeSyncMeta(deps: SyncDeps, kind: LearnerDocumentKind, patch: Partial<StoredSyncMeta>): StoredSyncMeta {
  const previous = readSyncMeta(deps.storage, kind);
  const next: StoredSyncMeta = {
    serverRevision: null,
    dirty: false,
    status: "PENDING",
    lastSyncedAt: null,
    conflictBackupKey: null,
    message: null,
    ...previous,
    ...patch,
  };
  deps.storage.setItem(syncMetaKey(kind), JSON.stringify(next));
  return next;
}

/** Called by a view after a successful local save. */
export function markLocalWrite(storage: Pick<Storage, "getItem" | "setItem">, kind: LearnerDocumentKind): void {
  const previous = readSyncMeta(storage, kind);
  storage.setItem(syncMetaKey(kind), JSON.stringify({ serverRevision: null, lastSyncedAt: null, conflictBackupKey: null, message: null, ...previous, dirty: true, status: "PENDING" }));
}

async function fetchServer(deps: SyncDeps, kind: LearnerDocumentKind): Promise<ServerView> {
  try {
    const response = await deps.fetch(`/api/learner-store/${kind.key}`, { cache: "no-store" });
    if (response.status === 404) return { status: "EMPTY" };
    if (response.status !== 200) return { status: "UNAVAILABLE" };
    const body = (await response.json()) as { revision: number; document: unknown };
    return { status: "PRESENT", revision: body.revision, payload: JSON.stringify(body.document) };
  } catch {
    return { status: "UNAVAILABLE" };
  }
}

export type SyncOutcome = SyncStatus | "NOOP" | "RETRY";

/**
 * One reconciliation pass for one document. Never discards data: before the cache is
 * replaced, it checks the cache did not change meanwhile, and on conflict it preserves the
 * local copy under a dated backup key.
 */
export async function syncDocument(deps: SyncDeps, kind: LearnerDocumentKind, attempt = 0): Promise<SyncOutcome> {
  const local = deps.storage.getItem(kind.storageKey);
  const meta = readSyncMeta(deps.storage, kind);
  const server = await fetchServer(deps, kind);
  const action = planSync(meta, local, server);
  const now = deps.now().toISOString();
  const unchanged = () => deps.storage.getItem(kind.storageKey) === local;

  switch (action.type) {
    case "OFFLINE":
      writeSyncMeta(deps, kind, { status: "OFFLINE", dirty: meta?.dirty ?? local !== null, message: null });
      return "OFFLINE";
    case "NOOP":
      writeSyncMeta(deps, kind, { status: "SYNCED", dirty: false, serverRevision: server.status === "PRESENT" ? server.revision : null, lastSyncedAt: now, message: null });
      return "NOOP";
    case "PULL":
      if (!unchanged()) return "RETRY";
      deps.storage.setItem(kind.storageKey, action.payload);
      writeSyncMeta(deps, kind, { status: "SYNCED", dirty: false, serverRevision: action.revision, lastSyncedAt: now, message: null });
      deps.announce(LEARNER_DOCUMENTS_CHANGED_EVENT);
      return "SYNCED";
    case "CONFLICT_KEEP_SERVER": {
      if (!unchanged()) return "RETRY";
      const backupKey = `${kind.storageKey}:conflict:${now}`;
      deps.storage.setItem(backupKey, local ?? "");
      if (deps.storage.getItem(backupKey) !== (local ?? "")) {
        writeSyncMeta(deps, kind, { status: "REJECTED", message: "Ta copie n'a pas pu être mise de côté : la sauvegarde est suspendue et rien n'a été remplacé." });
        return "REJECTED";
      }
      deps.storage.setItem(kind.storageKey, action.payload);
      writeSyncMeta(deps, kind, {
        status: "CONFLICT_RESOLVED",
        dirty: false,
        serverRevision: action.revision,
        lastSyncedAt: now,
        conflictBackupKey: backupKey,
        message: "Une version plus récente, enregistrée depuis un autre navigateur, a été gardée. Ta copie est conservée : tu peux la télécharger.",
      });
      deps.announce(LEARNER_DOCUMENTS_CHANGED_EVENT);
      return "CONFLICT_RESOLVED";
    }
    case "PUSH": {
      let document: unknown;
      try {
        document = JSON.parse(local ?? "null");
      } catch {
        writeSyncMeta(deps, kind, { status: "REJECTED", message: "Données illisibles dans ce navigateur : elles ne sont pas sauvegardées." });
        return "REJECTED";
      }
      let response: Pick<Response, "status" | "json">;
      try {
        response = await deps.fetch(`/api/learner-store/${kind.key}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expectedRevision: action.expectedRevision, document }),
        });
      } catch {
        writeSyncMeta(deps, kind, { status: "OFFLINE", dirty: true });
        return "OFFLINE";
      }
      if (response.status === 200) {
        const body = (await response.json()) as { revision: number };
        // If the cache changed during the request, it stays dirty and is pushed next time.
        writeSyncMeta(deps, kind, { status: unchanged() ? "SYNCED" : "PENDING", dirty: !unchanged(), serverRevision: body.revision, lastSyncedAt: now, message: null });
        return unchanged() ? "SYNCED" : "RETRY";
      }
      if (response.status === 409 && attempt === 0) return syncDocument(deps, kind, 1);
      if (response.status === 422 || response.status === 400 || response.status === 413) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        writeSyncMeta(deps, kind, { status: "REJECTED", dirty: true, message: body.error ?? "Sauvegarde refusée : au moins une donnée est invalide." });
        return "REJECTED";
      }
      writeSyncMeta(deps, kind, { status: "OFFLINE", dirty: true });
      return "OFFLINE";
    }
  }
}

export async function syncAll(deps: SyncDeps): Promise<Record<string, SyncOutcome>> {
  const outcomes: Record<string, SyncOutcome> = {};
  for (const kind of LEARNER_DOCUMENTS) {
    let outcome = await syncDocument(deps, kind);
    if (outcome === "RETRY") outcome = await syncDocument(deps, kind);
    outcomes[kind.key] = outcome;
  }
  return outcomes;
}
