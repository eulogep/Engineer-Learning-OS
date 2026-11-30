import { emptyWorkspace, isDayKey } from "./core.ts";
import { ACADEMIC_WORKSPACE_SCHEMA_VERSION, CHAPTER_PROGRESS, type AcademicWorkspace } from "./types.ts";

/**
 * Serialization, import validation and a local repository.
 *
 * The workspace is personal data: it stays on the device (localStorage) and is only
 * exported as a file when the learner asks for it. Imported JSON is untrusted input and
 * is validated field by field; an unknown schema version is refused, never guessed.
 */

export const ACADEMIC_WORKSPACE_STORAGE_KEY = "engineer-learning-os:academic-management:v1";
export const EXPORT_FORMAT = "elos.academic-workspace" as const;

export type ParseResult = { ok: true; workspace: AcademicWorkspace } | { ok: false; error: string };

export function serializeWorkspace(workspace: AcademicWorkspace, exportedAt: Date): string {
  return JSON.stringify({ format: EXPORT_FORMAT, exportedAt: exportedAt.toISOString(), workspace }, null, 2);
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown, max = 200) => typeof value === "string" && value.length <= max;
const isNullableText = (value: unknown) => value === null || isText(value);
const isNullableNumber = (value: unknown) => value === null || (typeof value === "number" && Number.isFinite(value));
const isStatus = (value: unknown) => value === "ACTIVE" || value === "ARCHIVED";

function everyItem(value: unknown, check: (item: Json) => boolean): boolean {
  return Array.isArray(value) && value.length <= 10_000 && value.every((item) => isObject(item) && check(item));
}

/**
 * Versioned migrations. Each step is additive and pure; the original payload is not
 * mutated. Unknown or future versions return null and are refused by the callers.
 */
export function migrateWorkspacePayload(value: unknown): unknown {
  if (!isObject(value)) return null;
  let current: Json = value;
  if (current.schemaVersion === 1) {
    current = { ...current, schemaVersion: 2, documentLinks: [] };
  }
  if (current.schemaVersion === 2) {
    const chapters = Array.isArray(current.chapters) ? current.chapters.map((chapter) => (isObject(chapter) ? { ...chapter, notions: [] } : chapter)) : current.chapters;
    current = { ...current, schemaVersion: 3, chapters };
  }
  return current.schemaVersion === ACADEMIC_WORKSPACE_SCHEMA_VERSION ? current : null;
}

function validWorkspace(value: unknown): value is AcademicWorkspace {
  if (!isObject(value)) return false;
  if (value.schemaVersion !== ACADEMIC_WORKSPACE_SCHEMA_VERSION) return false;
  if (typeof value.revision !== "number" || !Number.isInteger(value.revision) || value.revision < 0) return false;
  const rules = value.rules;
  if (!isObject(rules) || !isNullableNumber(rules.scale) || !isNullableNumber(rules.passThreshold)) return false;
  if (rules.gradeWeighting !== null && rules.gradeWeighting !== "EXPLICIT_WEIGHTS" && rules.gradeWeighting !== "EQUAL_WEIGHTS") return false;
  const dated = (item: Json) => isText(item.id) && isText(item.label) && isDayKey(item.startsOn) && isDayKey(item.endsOn) && isStatus(item.status);
  return (
    everyItem(value.years, dated) &&
    everyItem(value.semesters, (item) => dated(item) && isText(item.yearId)) &&
    everyItem(
      value.subjects,
      (item) =>
        isText(item.id) &&
        isText(item.semesterId) &&
        isText(item.title) &&
        isNullableText(item.code) &&
        isNullableText(item.domain) &&
        isNullableText(item.teacher) &&
        isNullableNumber(item.coefficient) &&
        isStatus(item.status) &&
        isText(item.createdAt) &&
        isText(item.updatedAt) &&
        everyItem(item.examDates, (exam) => isText(exam.id) && isText(exam.label) && isDayKey(exam.on)),
    ) &&
    everyItem(
      value.chapters,
      (item) =>
        isText(item.id) &&
        isText(item.subjectId) &&
        isText(item.title) &&
        typeof item.order === "number" &&
        CHAPTER_PROGRESS.includes(item.progress as (typeof CHAPTER_PROGRESS)[number]) &&
        Array.isArray(item.notions) &&
        item.notions.length <= 100 &&
        item.notions.every((notion) => isText(notion, 200)),
    ) &&
    everyItem(
      value.grades,
      (item) =>
        isText(item.id) &&
        isText(item.subjectId) &&
        isText(item.label) &&
        typeof item.value === "number" &&
        typeof item.outOf === "number" &&
        item.outOf > 0 &&
        item.value >= 0 &&
        item.value <= item.outOf &&
        isNullableNumber(item.weight) &&
        (item.kind === "OFFICIAL" || item.kind === "ESTIMATED") &&
        isDayKey(item.recordedOn),
    ) &&
    everyItem(
      value.documentLinks,
      (item) =>
        isText(item.id) &&
        isText(item.subjectId) &&
        (item.chapterId === null || isText(item.chapterId)) &&
        isText(item.documentId) &&
        (item.documentId as string).length > 0 &&
        isText(item.documentTitle) &&
        isText(item.linkedAt),
    )
  );
}

/** Referential integrity: every child must point to an existing parent. */
function referencesAreConsistent(workspace: AcademicWorkspace): boolean {
  const years = new Set(workspace.years.map((year) => year.id));
  const semesters = new Set(workspace.semesters.map((semester) => semester.id));
  const subjects = new Set(workspace.subjects.map((subject) => subject.id));
  return (
    workspace.semesters.every((semester) => years.has(semester.yearId)) &&
    workspace.subjects.every((subject) => semesters.has(subject.semesterId)) &&
    workspace.chapters.every((chapter) => subjects.has(chapter.subjectId)) &&
    workspace.grades.every((grade) => subjects.has(grade.subjectId)) &&
    workspace.documentLinks.every(
      (link) =>
        subjects.has(link.subjectId) &&
        (link.chapterId === null || workspace.chapters.some((chapter) => chapter.id === link.chapterId && chapter.subjectId === link.subjectId)),
    )
  );
}

/**
 * Validates a stored workspace (browser cache or server database): migrates older schema
 * versions, then checks every record and the references between them. Null when invalid.
 */
export function parseStoredWorkspace(value: unknown): AcademicWorkspace | null {
  const migrated = migrateWorkspacePayload(value);
  return validWorkspace(migrated) && referencesAreConsistent(migrated) ? migrated : null;
}

export function parseWorkspaceExport(text: string): ParseResult {
  if (text.length > 5_000_000) return { ok: false, error: "Fichier trop volumineux." };
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return { ok: false, error: "Le fichier n'est pas un JSON valide." };
  }
  if (!isObject(payload) || payload.format !== EXPORT_FORMAT) return { ok: false, error: "Format d'export non reconnu." };
  const migrated = migrateWorkspacePayload(payload.workspace);
  if (migrated === null) return { ok: false, error: "Version de schéma non prise en charge." };
  if (!validWorkspace(migrated)) return { ok: false, error: "Contenu invalide : au moins un enregistrement est mal formé." };
  if (!referencesAreConsistent(migrated)) return { ok: false, error: "Contenu incohérent : référence vers un élément absent." };
  return { ok: true, workspace: migrated };
}

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

export type LoadResult = { status: "LOADED" | "EMPTY"; workspace: AcademicWorkspace } | { status: "CORRUPTED"; workspace: AcademicWorkspace; raw: string };

export type SaveResult = { ok: true } | { ok: false; reason: "CONFLICT" | "STORAGE_UNAVAILABLE" | "WRITE_FAILED"; currentRevision?: number };

export function loadWorkspace(storage: KeyValueStorage | null): LoadResult {
  if (!storage) return { status: "EMPTY", workspace: emptyWorkspace() };
  const raw = storage.getItem(ACADEMIC_WORKSPACE_STORAGE_KEY);
  if (raw === null) return { status: "EMPTY", workspace: emptyWorkspace() };
  try {
    const parsed = migrateWorkspacePayload(JSON.parse(raw));
    if (validWorkspace(parsed) && referencesAreConsistent(parsed)) return { status: "LOADED", workspace: parsed };
  } catch {
    // fall through: corrupted data is reported, never silently replaced.
  }
  return { status: "CORRUPTED", workspace: emptyWorkspace(), raw };
}

/**
 * Explicit learner action after a CORRUPTED load: the unreadable payload is preserved
 * under a dated backup key before an empty workspace replaces it. Nothing is discarded.
 */
export function quarantineCorruptedWorkspace(storage: KeyValueStorage, now: Date): { ok: true; backupKey: string } | { ok: false } {
  const raw = storage.getItem(ACADEMIC_WORKSPACE_STORAGE_KEY);
  if (raw === null) return { ok: false };
  const backupKey = `${ACADEMIC_WORKSPACE_STORAGE_KEY}:corrupted:${now.toISOString()}`;
  try {
    storage.setItem(backupKey, raw);
    if (storage.getItem(backupKey) !== raw) return { ok: false };
    storage.setItem(ACADEMIC_WORKSPACE_STORAGE_KEY, JSON.stringify(emptyWorkspace()));
    return { ok: true, backupKey };
  } catch {
    return { ok: false };
  }
}

/**
 * Optimistic concurrency: the save is refused when another tab stored a newer revision
 * than the one this change was based on. Corrupted stored data is never overwritten.
 */
export function saveWorkspace(storage: KeyValueStorage | null, workspace: AcademicWorkspace, basedOnRevision: number): SaveResult {
  if (!storage) return { ok: false, reason: "STORAGE_UNAVAILABLE" };
  const current = loadWorkspace(storage);
  if (current.status === "CORRUPTED") return { ok: false, reason: "CONFLICT" };
  if (current.workspace.revision !== basedOnRevision) return { ok: false, reason: "CONFLICT", currentRevision: current.workspace.revision };
  try {
    storage.setItem(ACADEMIC_WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
    return { ok: true };
  } catch {
    return { ok: false, reason: "WRITE_FAILED" };
  }
}
