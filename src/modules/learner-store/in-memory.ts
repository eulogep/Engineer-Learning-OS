import { HISTORY_RETENTION, revisionsToPrune, type LearnerDocumentRepository, type StoredDocument, type WriteResult } from "./core.ts";

/** Reference adapter for tests; same contract as the Prisma adapter. */
export function inMemoryLearnerDocuments(now: () => Date = () => new Date()): LearnerDocumentRepository {
  const documents = new Map<string, StoredDocument>();
  const revisions = new Map<string, { revision: number; schemaVersion: number; payload: string; createdAt: string }[]>();
  const id = (learnerId: string, key: string) => `${learnerId}\u0000${key}`;
  return {
    async get(learnerId, key) {
      return documents.get(id(learnerId, key)) ?? null;
    },
    async put(learnerId, key, input): Promise<WriteResult> {
      const current = documents.get(id(learnerId, key)) ?? null;
      if ((current?.revision ?? 0) !== input.expectedRevision) return { status: "CONFLICT", current };
      const stamp = now().toISOString();
      const document: StoredDocument = { key, schemaVersion: input.schemaVersion, revision: input.expectedRevision + 1, payload: input.payload, updatedAt: stamp };
      documents.set(id(learnerId, key), document);
      const history = [...(revisions.get(id(learnerId, key)) ?? []), { revision: document.revision, schemaVersion: document.schemaVersion, payload: document.payload, createdAt: stamp }];
      const prune = new Set(revisionsToPrune(history.map((entry) => entry.revision), HISTORY_RETENTION));
      revisions.set(id(learnerId, key), history.filter((entry) => !prune.has(entry.revision)));
      return { status: "WRITTEN", document };
    },
    async history(learnerId, key) {
      return (revisions.get(id(learnerId, key)) ?? []).map(({ revision, schemaVersion, createdAt }) => ({ revision, schemaVersion, createdAt })).reverse();
    },
  };
}
