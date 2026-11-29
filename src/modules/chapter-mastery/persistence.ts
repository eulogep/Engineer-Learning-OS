import { emptyStore } from "./core.ts";
import { CHAPTER_MASTERY_SCHEMA_VERSION, type ChapterMasteryStore } from "./types.ts";

/**
 * Local persistence (this browser only). Same contract as the academic workspace: optimistic
 * concurrency on `revision`, corrupted data reported and never overwritten.
 */

export const CHAPTER_MASTERY_STORAGE_KEY = "engineer-learning-os:chapter-mastery:v1";

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown, max = 2000) => typeof value === "string" && value.length <= max;
const isCount = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= 0;
const textList = (value: unknown) => Array.isArray(value) && value.length <= 1000 && value.every((item) => isText(item));

function validSource(value: unknown): boolean {
  return isObject(value) && isText(value.documentId) && isCount(value.pageNumber) && isText(value.passageId) && isText(value.quote);
}

function validItem(value: unknown): boolean {
  if (!isObject(value)) return false;
  const answered = value.answer !== null;
  return (
    isText(value.id) &&
    isText(value.prompt) &&
    textList(value.choices) &&
    isText(value.expected) &&
    (value.choices as string[]).includes(value.expected as string) &&
    Array.isArray(value.sources) &&
    value.sources.every(validSource) &&
    (answered ? isText(value.answer) && typeof value.correct === "boolean" && isText(value.answeredAt) : value.correct === null && value.answeredAt === null)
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

function validEvidence(value: unknown): boolean {
  return (
    isObject(value) &&
    isText(value.id) &&
    isText(value.sessionId) &&
    isText(value.subjectId) &&
    isText(value.chapterId) &&
    isText(value.createdAt) &&
    value.kind === "CHAPTER_QUIZ" &&
    value.skill === "RECOGNITION" &&
    value.evaluationMethod === "DETERMINISTIC_CHOICE" &&
    value.assistance === "NONE" &&
    typeof value.complete === "boolean" &&
    isCount(value.itemCount) &&
    isCount(value.correctCount) &&
    (value.correctCount as number) <= (value.itemCount as number) &&
    textList(value.questionIds) &&
    textList(value.sourceDocumentIds)
  );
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
    value.evidence.every(validEvidence)
  );
}

export type LoadResult = { status: "LOADED" | "EMPTY"; store: ChapterMasteryStore } | { status: "CORRUPTED"; store: ChapterMasteryStore };
export type SaveResult = { ok: true } | { ok: false; reason: "CONFLICT" | "STORAGE_UNAVAILABLE" | "WRITE_FAILED" };

export function loadStore(storage: KeyValueStorage | null): LoadResult {
  const raw = storage?.getItem(CHAPTER_MASTERY_STORAGE_KEY) ?? null;
  if (raw === null) return { status: "EMPTY", store: emptyStore() };
  try {
    const parsed: unknown = JSON.parse(raw);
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
