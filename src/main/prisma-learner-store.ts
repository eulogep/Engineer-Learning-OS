import type { PrismaClient } from "@prisma/client";
import { HISTORY_RETENTION, revisionsToPrune, type LearnerDocumentRepository, type StoredDocument, type WriteResult } from "../modules/learner-store/core.ts";

type Row = { key: string; schemaVersion: number; revision: number; payload: string; updatedAt: Date };

const toStored = (row: Row): StoredDocument => ({ key: row.key, schemaVersion: row.schemaVersion, revision: row.revision, payload: row.payload, updatedAt: row.updatedAt.toISOString() });

const isUniqueViolation = (cause: unknown) => typeof cause === "object" && cause !== null && (cause as { code?: unknown }).code === "P2002";

/**
 * SQLite adapter (Prisma). Each write runs in one transaction: revision check, upsert,
 * history entry and pruning to the latest HISTORY_RETENTION revisions. A concurrent first
 * write is detected through the primary key and reported as a conflict.
 */
export function prismaLearnerDocuments(db: PrismaClient): LearnerDocumentRepository {
  return {
    async get(learnerId, key) {
      const row = await db.learnerDocument.findUnique({ where: { learnerId_key: { learnerId, key } } });
      return row ? toStored(row) : null;
    },

    async put(learnerId, key, input): Promise<WriteResult> {
      try {
        return await db.$transaction(async (tx) => {
          const current = await tx.learnerDocument.findUnique({ where: { learnerId_key: { learnerId, key } } });
          if ((current?.revision ?? 0) !== input.expectedRevision) return { status: "CONFLICT", current: current ? toStored(current) : null } as const;
          const revision = input.expectedRevision + 1;
          let row: Row;
          if (current) {
            const updated = await tx.learnerDocument.updateMany({
              where: { learnerId, key, revision: input.expectedRevision },
              data: { revision, schemaVersion: input.schemaVersion, payload: input.payload },
            });
            if (updated.count !== 1) return { status: "CONFLICT", current: toStored(current) } as const;
            row = (await tx.learnerDocument.findUniqueOrThrow({ where: { learnerId_key: { learnerId, key } } })) as Row;
          } else {
            row = await tx.learnerDocument.create({ data: { learnerId, key, revision, schemaVersion: input.schemaVersion, payload: input.payload } });
          }
          await tx.learnerDocumentRevision.create({ data: { learnerId, key, revision, schemaVersion: input.schemaVersion, payload: input.payload } });
          const kept = await tx.learnerDocumentRevision.findMany({ where: { learnerId, key }, select: { revision: true } });
          const prune = revisionsToPrune(kept.map((entry) => entry.revision), HISTORY_RETENTION);
          if (prune.length) await tx.learnerDocumentRevision.deleteMany({ where: { learnerId, key, revision: { in: prune } } });
          return { status: "WRITTEN", document: toStored(row) } as const;
        });
      } catch (cause) {
        if (isUniqueViolation(cause)) {
          const current = await db.learnerDocument.findUnique({ where: { learnerId_key: { learnerId, key } } });
          return { status: "CONFLICT", current: current ? toStored(current) : null };
        }
        throw cause;
      }
    },

    async history(learnerId, key) {
      const rows = await db.learnerDocumentRevision.findMany({
        where: { learnerId, key },
        orderBy: { revision: "desc" },
        select: { revision: true, schemaVersion: true, createdAt: true },
      });
      return rows.map((row) => ({ revision: row.revision, schemaVersion: row.schemaVersion, createdAt: row.createdAt.toISOString() }));
    },
  };
}
