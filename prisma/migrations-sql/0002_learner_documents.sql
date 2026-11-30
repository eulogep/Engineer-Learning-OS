-- 0002 — Learner documents (T-ELOS-003, ADR-0008). Additive: no existing table is touched.
-- One row per learner and document key (academic workspace, chapter mastery), holding the
-- validated aggregate as JSON with a server-managed revision, plus an append-only history.
-- Rollback: see docs/architecture/decisions/ADR-0008_SQLITE_LEARNER_DOCUMENTS.md (restore the
-- backup taken before this migration; dropping the tables is a manual, destructive step).
CREATE TABLE IF NOT EXISTS "LearnerDocument" (
  "learnerId" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "schemaVersion" INTEGER NOT NULL,
  "revision" INTEGER NOT NULL,
  "payload" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  PRIMARY KEY ("learnerId", "key")
);
CREATE TABLE IF NOT EXISTS "LearnerDocumentRevision" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "learnerId" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "schemaVersion" INTEGER NOT NULL,
  "payload" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "LearnerDocumentRevision_learnerId_key_revision_key" ON "LearnerDocumentRevision"("learnerId", "key", "revision");
CREATE INDEX IF NOT EXISTS "LearnerDocumentRevision_learnerId_key_idx" ON "LearnerDocumentRevision"("learnerId", "key");
