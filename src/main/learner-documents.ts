/**
 * Composition: which learner documents are persisted, how they are validated, and the
 * framework-independent use cases behind /api/learner-store/[key] (ADR-0008).
 */
import { ACADEMIC_WORKSPACE_STORAGE_KEY, parseStoredWorkspace } from "../modules/academic-management/persistence.ts";
import { CHAPTER_MASTERY_STORAGE_KEY, parseStoredStore } from "../modules/chapter-mastery/persistence.ts";
import { MAX_PAYLOAD_BYTES, type LearnerDocumentRepository } from "../modules/learner-store/core.ts";

/** ADR-0002: a single local learner profile; the id keeps a future migration possible. */
export const LOCAL_LEARNER_ID = "local";

/** Fired in the browser after the sync bridge replaced a cached document with the server's. */
export const LEARNER_DOCUMENTS_CHANGED_EVENT = "elos:learner-documents-changed";
/** Fired by a view after it saved a document locally, so the bridge pushes it. */
export const LEARNER_DOCUMENT_LOCAL_WRITE_EVENT = "elos:learner-document-local-write";

export type LearnerDocumentKind = Readonly<{
  key: string;
  label: string;
  /** localStorage key of the browser cache. */
  storageKey: string;
  /** Migrates and validates; returns the normalised value with its schema version, or null. */
  parse: (value: unknown) => { value: unknown; schemaVersion: number } | null;
}>;

export const LEARNER_DOCUMENTS: readonly LearnerDocumentKind[] = [
  {
    key: "academic-workspace",
    label: "Cursus",
    storageKey: ACADEMIC_WORKSPACE_STORAGE_KEY,
    parse: (value) => {
      const workspace = parseStoredWorkspace(value);
      return workspace ? { value: workspace, schemaVersion: workspace.schemaVersion } : null;
    },
  },
  {
    key: "chapter-mastery",
    label: "Entraînement",
    storageKey: CHAPTER_MASTERY_STORAGE_KEY,
    parse: (value) => {
      const store = parseStoredStore(value);
      return store ? { value: store, schemaVersion: store.schemaVersion } : null;
    },
  },
];

export function learnerDocumentKind(key: string): LearnerDocumentKind | null {
  return LEARNER_DOCUMENTS.find((kind) => kind.key === key) ?? null;
}

export type ApiResult = Readonly<{ status: number; body: Record<string, unknown> }>;

const error = (status: number, code: string, message: string, extra: Record<string, unknown> = {}): ApiResult => ({ status, body: { code, error: message, ...extra } });

export async function readLearnerDocument(repository: LearnerDocumentRepository, key: string): Promise<ApiResult> {
  const kind = learnerDocumentKind(key);
  if (!kind) return error(404, "UNKNOWN_DOCUMENT", "Document inconnu.");
  const stored = await repository.get(LOCAL_LEARNER_ID, key);
  if (!stored) return error(404, "EMPTY", "Aucune version enregistrée dans la base.");
  return { status: 200, body: { key, revision: stored.revision, schemaVersion: stored.schemaVersion, updatedAt: stored.updatedAt, document: JSON.parse(stored.payload) } };
}

/**
 * Body: `{ expectedRevision: number, document: object }`. The document is migrated and
 * validated with the same rules as the browser before being stored; the server keeps the
 * normalised version. A stale `expectedRevision` returns 409 with the current version.
 */
export async function writeLearnerDocument(repository: LearnerDocumentRepository, key: string, body: unknown): Promise<ApiResult> {
  const kind = learnerDocumentKind(key);
  if (!kind) return error(404, "UNKNOWN_DOCUMENT", "Document inconnu.");
  if (typeof body !== "object" || body === null || Array.isArray(body)) return error(400, "INVALID_BODY", "Corps de requête invalide.");
  const { expectedRevision, document } = body as Record<string, unknown>;
  if (typeof expectedRevision !== "number" || !Number.isInteger(expectedRevision) || expectedRevision < 0) {
    return error(400, "INVALID_REVISION", "Révision attendue invalide.");
  }
  const parsed = kind.parse(document);
  if (!parsed) return error(422, "INVALID_DOCUMENT", "Document refusé : au moins un enregistrement est invalide.");
  const payload = JSON.stringify(parsed.value);
  if (new TextEncoder().encode(payload).length > MAX_PAYLOAD_BYTES) return error(413, "TOO_LARGE", "Document trop volumineux.");
  const result = await repository.put(LOCAL_LEARNER_ID, key, { expectedRevision, schemaVersion: parsed.schemaVersion, payload });
  if (result.status === "CONFLICT") {
    return error(409, "CONFLICT", "Une version plus récente est enregistrée dans la base.", {
      current: result.current ? { revision: result.current.revision, document: JSON.parse(result.current.payload) } : null,
    });
  }
  return { status: 200, body: { key, revision: result.document.revision, schemaVersion: result.document.schemaVersion, updatedAt: result.document.updatedAt } };
}

/** Maps infrastructure failures to a 503 the browser treats as "database unavailable". */
export function unavailable(cause: unknown): ApiResult {
  const code = typeof cause === "object" && cause !== null && "code" in cause ? String((cause as { code: unknown }).code) : "";
  return code === "P2021"
    ? error(503, "DATABASE_NOT_INITIALIZED", "Base locale non initialisée : lancez « npm run db:setup:local ».")
    : error(503, "DATABASE_UNAVAILABLE", "Base de données indisponible : les données restent enregistrées dans ce navigateur.");
}
