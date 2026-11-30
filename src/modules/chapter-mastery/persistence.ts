import { emptyStore } from "./core.ts";
import { CHAPTER_MASTERY_SCHEMA_VERSION, type ChapterMasteryStore } from "./types.ts";

/**
 * Local persistence (this browser only). Same contract as the academic workspace: versioned
 * additive migrations, optimistic concurrency on `revision`, corrupted data reported and
 * never overwritten.
 */

export const CHAPTER_MASTERY_STORAGE_KEY = "engineer-learning-os:chapter-mastery:v1";

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown, max = 2000) => typeof value === "string" && value.length <= max;
const isCount = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= 0;
const isUnit = (value: unknown) => typeof value === "number" && value >= 0 && value <= 1;
const isAmount = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0;
const textList = (value: unknown, max = 1000) => Array.isArray(value) && value.length <= max && value.every((item) => isText(item));

/** v1 → v2: items gain kind/rubric/hints/grading/credit; evidence gains credit and skills. */
export function migrateStorePayload(value: unknown): unknown {
  if (!isObject(value)) return null;
  let current: Json = value;
  if (current.schemaVersion === 1) {
    const sessions = Array.isArray(current.sessions)
      ? current.sessions.map((session) =>
          isObject(session) && Array.isArray(session.items)
            ? {
                ...session,
                items: session.items.map((item) =>
                  isObject(item)
                    ? { ...item, kind: "CHOICE", rubric: [], hints: [], hintsUsed: 0, grading: null, credit: item.answer === null ? null : item.correct ? 1 : 0 }
                    : item,
                ),
              }
            : session,
        )
      : current.sessions;
    const evidence = Array.isArray(current.evidence)
      ? current.evidence.map((item) => {
          if (!isObject(item)) return item;
          const { skill: _skill, ...rest } = item;
          const itemCount = typeof item.itemCount === "number" ? item.itemCount : 0;
          const correctCount = typeof item.correctCount === "number" ? item.correctCount : 0;
          return {
            ...rest,
            kind: "CHAPTER_PRACTICE",
            evaluationMethod: "DETERMINISTIC",
            credit: correctCount,
            hintsUsed: 0,
            skills: { RECOGNITION: { items: itemCount, credit: correctCount, hintsUsed: 0 }, EXPLANATION: { items: 0, credit: 0, hintsUsed: 0 } },
          };
        })
      : current.evidence;
    current = { ...current, schemaVersion: 2, sessions, evidence, contests: [] };
  }
  return current.schemaVersion === CHAPTER_MASTERY_SCHEMA_VERSION ? current : null;
}

function validSource(value: unknown): boolean {
  return isObject(value) && isText(value.documentId) && isCount(value.pageNumber) && isText(value.passageId) && isText(value.quote);
}

function validRubric(value: unknown): boolean {
  return Array.isArray(value) && value.length <= 20 && value.every((term) => isObject(term) && isText(term.key, 100) && isText(term.label, 100));
}

function validGrading(value: unknown): boolean {
  return (
    isObject(value) &&
    isUnit(value.coverage) &&
    textList(value.covered, 20) &&
    textList(value.missing, 20) &&
    (value.verdict === "PASS" || value.verdict === "PARTIAL" || value.verdict === "FAIL")
  );
}

function validItem(value: unknown): boolean {
  if (!isObject(value)) return false;
  const open = value.kind === "OPEN";
  if (!open && value.kind !== "CHOICE") return false;
  if (!isText(value.id) || !isText(value.prompt) || !isText(value.expected) || !textList(value.choices, 6)) return false;
  if (!validRubric(value.rubric) || !textList(value.hints, 3) || !isCount(value.hintsUsed) || (value.hintsUsed as number) > (value.hints as string[]).length) return false;
  if (!Array.isArray(value.sources) || !value.sources.every(validSource)) return false;
  if (open ? (value.choices as string[]).length !== 0 : !(value.choices as string[]).includes(value.expected as string)) return false;
  if (value.answer === null) return value.correct === null && value.grading === null && value.credit === null && value.answeredAt === null;
  return (
    isText(value.answer) &&
    typeof value.correct === "boolean" &&
    isUnit(value.credit) &&
    isText(value.answeredAt) &&
    (open ? validGrading(value.grading) : value.grading === null)
  );
}

function validSession(value: unknown): boolean {
  return (
    isObject(value) &&
    isText(value.id) &&
    isText(value.subjectId) &&
    isText(value.chapterId) &&
    isText(value.generator) &&
    (value.status === "IN_PROGRESS" || value.status === "COMPLETED" || value.status === "ABANDONED") &&
    isText(value.startedAt) &&
    (value.endedAt === null || isText(value.endedAt)) &&
    Array.isArray(value.items) &&
    value.items.length <= 50 &&
    value.items.every(validItem)
  );
}

function validTally(value: unknown): boolean {
  return isObject(value) && isCount(value.items) && isAmount(value.credit) && (value.credit as number) <= (value.items as number) && isCount(value.hintsUsed);
}

function validEvidence(value: unknown): boolean {
  return (
    isObject(value) &&
    isText(value.id) &&
    isText(value.sessionId) &&
    isText(value.subjectId) &&
    isText(value.chapterId) &&
    isText(value.createdAt) &&
    value.kind === "CHAPTER_PRACTICE" &&
    value.evaluationMethod === "DETERMINISTIC" &&
    (value.assistance === "NONE" || value.assistance === "HINTS") &&
    typeof value.complete === "boolean" &&
    isCount(value.itemCount) &&
    isCount(value.correctCount) &&
    (value.correctCount as number) <= (value.itemCount as number) &&
    isAmount(value.credit) &&
    (value.credit as number) <= (value.itemCount as number) &&
    isCount(value.hintsUsed) &&
    isObject(value.skills) &&
    validTally(value.skills.RECOGNITION) &&
    validTally(value.skills.EXPLANATION) &&
    textList(value.questionIds) &&
    textList(value.sourceDocumentIds)
  );
}

function validContest(value: unknown): boolean {
  return isObject(value) && isText(value.id) && isText(value.sessionId) && isText(value.itemId) && isText(value.chapterId) && isText(value.createdAt) && isText(value.reason, 500);
}

export function validStore(value: unknown): value is ChapterMasteryStore {
  return (
    isObject(value) &&
    value.schemaVersion === CHAPTER_MASTERY_SCHEMA_VERSION &&
    isCount(value.revision) &&
    Array.isArray(value.sessions) &&
    value.sessions.length <= 10_000 &&
    value.sessions.every(validSession) &&
    Array.isArray(value.evidence) &&
    value.evidence.length <= 10_000 &&
    value.evidence.every(validEvidence) &&
    Array.isArray(value.contests) &&
    value.contests.length <= 10_000 &&
    value.contests.every(validContest)
  );
}

/** Validates a stored practice store (browser cache or server), migrating older versions. */
export function parseStoredStore(value: unknown): ChapterMasteryStore | null {
  const migrated = migrateStorePayload(value);
  return validStore(migrated) ? migrated : null;
}

export type LoadResult = { status: "LOADED" | "EMPTY"; store: ChapterMasteryStore } | { status: "CORRUPTED"; store: ChapterMasteryStore };
export type SaveResult = { ok: true } | { ok: false; reason: "CONFLICT" | "STORAGE_UNAVAILABLE" | "WRITE_FAILED" };

export function loadStore(storage: KeyValueStorage | null): LoadResult {
  const raw = storage?.getItem(CHAPTER_MASTERY_STORAGE_KEY) ?? null;
  if (raw === null) return { status: "EMPTY", store: emptyStore() };
  try {
    const parsed = migrateStorePayload(JSON.parse(raw));
    if (validStore(parsed)) return { status: "LOADED", store: parsed };
  } catch {
    // reported below; never silently replaced
  }
  return { status: "CORRUPTED", store: emptyStore() };
}

export function saveStore(storage: KeyValueStorage | null, store: ChapterMasteryStore, basedOnRevision: number): SaveResult {
  if (!storage) return { ok: false, reason: "STORAGE_UNAVAILABLE" };
  const current = loadStore(storage);
  if (current.status === "CORRUPTED" || current.store.revision !== basedOnRevision) return { ok: false, reason: "CONFLICT" };
  try {
    storage.setItem(CHAPTER_MASTERY_STORAGE_KEY, JSON.stringify(store));
    return { ok: true };
  } catch {
    return { ok: false, reason: "WRITE_FAILED" };
  }
}
