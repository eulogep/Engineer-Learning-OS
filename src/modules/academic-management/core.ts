import {
  ACADEMIC_WORKSPACE_SCHEMA_VERSION,
  CHAPTER_PROGRESS,
  type AcademicWorkspace,
  type AverageResult,
  type Chapter,
  type ChapterProgress,
  type DayKey,
  type DocumentLink,
  type DomainContext,
  type ExamDate,
  type Grade,
  type GradeKind,
  type GradingRules,
  type MutationResult,
  type PriorityReason,
  type RecordStatus,
  type SemesterAverageResult,
  type Subject,
  type SubjectPriority,
  type ValidationError,
} from "./types.ts";

/** Version of the explainable priority heuristic. Bump when weights change. */
export const PRIORITY_MODEL_VERSION = "priority-v1" as const;

const MAX_TITLE = 120;
const MAX_COEFFICIENT = 100;

export function emptyWorkspace(): AcademicWorkspace {
  return {
    schemaVersion: ACADEMIC_WORKSPACE_SCHEMA_VERSION,
    revision: 0,
    rules: { scale: null, gradeWeighting: null, passThreshold: null },
    years: [],
    semesters: [],
    subjects: [],
    chapters: [],
    grades: [],
    documentLinks: [],
  };
}

// ---------------------------------------------------------------------------
// Dates — DayKeys are compared as UTC midnights so DST changes cannot shift a day.
// ---------------------------------------------------------------------------

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDayKey(value: unknown): value is DayKey {
  if (typeof value !== "string") return false;
  const match = DAY_KEY.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function dayIndex(key: DayKey): number {
  const [year, month, day] = key.split("-").map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function daysBetween(from: DayKey, to: DayKey): number {
  return dayIndex(to) - dayIndex(from);
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

function err(field: string, code: string, message: string): ValidationError {
  return { field, code, message };
}

function cleanText(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function optionalText(value: unknown, field: string, errors: ValidationError[]): string | null {
  if (value === null || value === undefined) return null;
  const text = cleanText(value);
  if (text.length > MAX_TITLE) errors.push(err(field, "TOO_LONG", `${field} dépasse ${MAX_TITLE} caractères.`));
  return text.length === 0 ? null : text;
}

function requiredTitle(value: unknown, field: string, errors: ValidationError[]): string {
  const text = cleanText(value);
  if (text.length === 0) errors.push(err(field, "REQUIRED", `${field} est obligatoire.`));
  else if (text.length > MAX_TITLE) errors.push(err(field, "TOO_LONG", `${field} dépasse ${MAX_TITLE} caractères.`));
  return text;
}

function dateRange(startsOn: unknown, endsOn: unknown, errors: ValidationError[]) {
  if (!isDayKey(startsOn)) errors.push(err("startsOn", "INVALID_DATE", "Date de début invalide (AAAA-MM-JJ)."));
  if (!isDayKey(endsOn)) errors.push(err("endsOn", "INVALID_DATE", "Date de fin invalide (AAAA-MM-JJ)."));
  if (isDayKey(startsOn) && isDayKey(endsOn) && daysBetween(startsOn, endsOn) < 0) {
    errors.push(err("endsOn", "END_BEFORE_START", "La date de fin précède la date de début."));
  }
}

function coefficientValue(value: unknown, errors: ValidationError[]): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number <= 0 || number > MAX_COEFFICIENT) {
    errors.push(err("coefficient", "INVALID_COEFFICIENT", `Le coefficient doit être compris entre 0 (exclu) et ${MAX_COEFFICIENT}.`));
    return null;
  }
  return number;
}

function commit(workspace: AcademicWorkspace, patch: Partial<Omit<AcademicWorkspace, "schemaVersion" | "revision">>): MutationResult {
  return { ok: true, workspace: { ...workspace, ...patch, revision: workspace.revision + 1 } };
}

function fail(errors: readonly ValidationError[]): MutationResult {
  return { ok: false, errors };
}

function findSubject(workspace: AcademicWorkspace, subjectId: string): Subject | undefined {
  return workspace.subjects.find((subject) => subject.id === subjectId);
}

// ---------------------------------------------------------------------------
// Grading rules
// ---------------------------------------------------------------------------

export function setGradingRules(workspace: AcademicWorkspace, rules: GradingRules): MutationResult {
  const errors: ValidationError[] = [];
  if (rules.scale !== null && (!Number.isFinite(rules.scale) || rules.scale <= 0 || rules.scale > 1000)) {
    errors.push(err("scale", "INVALID_SCALE", "Le barème doit être un nombre positif."));
  }
  if (rules.gradeWeighting !== null && rules.gradeWeighting !== "EXPLICIT_WEIGHTS" && rules.gradeWeighting !== "EQUAL_WEIGHTS") {
    errors.push(err("gradeWeighting", "INVALID_WEIGHTING", "Mode de pondération inconnu."));
  }
  if (rules.passThreshold !== null) {
    if (rules.scale === null) errors.push(err("passThreshold", "SCALE_REQUIRED", "Renseignez le barème avant le seuil."));
    else if (!Number.isFinite(rules.passThreshold) || rules.passThreshold < 0 || rules.passThreshold > rules.scale) {
      errors.push(err("passThreshold", "INVALID_THRESHOLD", "Le seuil doit être compris dans le barème."));
    }
  }
  return errors.length ? fail(errors) : commit(workspace, { rules: { ...rules } });
}

// ---------------------------------------------------------------------------
// Years and semesters
// ---------------------------------------------------------------------------

export function createYear(workspace: AcademicWorkspace, ctx: DomainContext, input: { label: unknown; startsOn: unknown; endsOn: unknown }): MutationResult {
  const errors: ValidationError[] = [];
  const label = requiredTitle(input.label, "label", errors);
  dateRange(input.startsOn, input.endsOn, errors);
  if (errors.length) return fail(errors);
  const year = { id: ctx.newId(), label, startsOn: input.startsOn as DayKey, endsOn: input.endsOn as DayKey, status: "ACTIVE" as const };
  return commit(workspace, { years: [...workspace.years, year] });
}

export function createSemester(
  workspace: AcademicWorkspace,
  ctx: DomainContext,
  input: { yearId: string; label: unknown; startsOn: unknown; endsOn: unknown },
): MutationResult {
  const errors: ValidationError[] = [];
  const year = workspace.years.find((candidate) => candidate.id === input.yearId);
  if (!year) errors.push(err("yearId", "UNKNOWN_YEAR", "Année universitaire introuvable."));
  else if (year.status === "ARCHIVED") errors.push(err("yearId", "ARCHIVED_YEAR", "Cette année est archivée."));
  const label = requiredTitle(input.label, "label", errors);
  dateRange(input.startsOn, input.endsOn, errors);
  if (year && isDayKey(input.startsOn) && isDayKey(input.endsOn)) {
    if (daysBetween(year.startsOn, input.startsOn) < 0 || daysBetween(input.endsOn, year.endsOn) < 0) {
      errors.push(err("startsOn", "OUTSIDE_YEAR", "Le semestre doit être compris dans l'année universitaire."));
    }
  }
  if (errors.length) return fail(errors);
  const semester = { id: ctx.newId(), yearId: input.yearId, label, startsOn: input.startsOn as DayKey, endsOn: input.endsOn as DayKey, status: "ACTIVE" as const };
  return commit(workspace, { semesters: [...workspace.semesters, semester] });
}

// ---------------------------------------------------------------------------
// Subjects
// ---------------------------------------------------------------------------

export type SubjectInput = {
  semesterId: string;
  title: unknown;
  code?: unknown;
  domain?: unknown;
  teacher?: unknown;
  coefficient?: unknown;
};

function duplicateTitle(workspace: AcademicWorkspace, semesterId: string, title: string, exceptId?: string) {
  const key = title.toLocaleLowerCase("fr");
  return workspace.subjects.some(
    (subject) => subject.semesterId === semesterId && subject.status === "ACTIVE" && subject.id !== exceptId && subject.title.toLocaleLowerCase("fr") === key,
  );
}

export function createSubject(workspace: AcademicWorkspace, ctx: DomainContext, input: SubjectInput): MutationResult {
  const errors: ValidationError[] = [];
  const semester = workspace.semesters.find((candidate) => candidate.id === input.semesterId);
  if (!semester) errors.push(err("semesterId", "UNKNOWN_SEMESTER", "Semestre introuvable."));
  else if (semester.status === "ARCHIVED") errors.push(err("semesterId", "ARCHIVED_SEMESTER", "Ce semestre est archivé."));
  const title = requiredTitle(input.title, "title", errors);
  const code = optionalText(input.code, "code", errors);
  const domain = optionalText(input.domain, "domain", errors);
  const teacher = optionalText(input.teacher, "teacher", errors);
  const coefficient = coefficientValue(input.coefficient, errors);
  if (title && semester && duplicateTitle(workspace, semester.id, title)) {
    errors.push(err("title", "DUPLICATE_SUBJECT", "Une matière active porte déjà ce nom dans ce semestre."));
  }
  if (errors.length) return fail(errors);
  const stamp = ctx.now().toISOString();
  const subject: Subject = {
    id: ctx.newId(),
    semesterId: input.semesterId,
    title,
    code,
    domain,
    teacher,
    coefficient,
    examDates: [],
    status: "ACTIVE",
    createdAt: stamp,
    updatedAt: stamp,
  };
  return commit(workspace, { subjects: [...workspace.subjects, subject] });
}

export function updateSubject(
  workspace: AcademicWorkspace,
  ctx: DomainContext,
  subjectId: string,
  patch: Partial<Omit<SubjectInput, "semesterId">>,
): MutationResult {
  const subject = findSubject(workspace, subjectId);
  if (!subject) return fail([err("subjectId", "UNKNOWN_SUBJECT", "Matière introuvable.")]);
  const errors: ValidationError[] = [];
  const title = "title" in patch ? requiredTitle(patch.title, "title", errors) : subject.title;
  const next: Subject = {
    ...subject,
    title,
    code: "code" in patch ? optionalText(patch.code, "code", errors) : subject.code,
    domain: "domain" in patch ? optionalText(patch.domain, "domain", errors) : subject.domain,
    teacher: "teacher" in patch ? optionalText(patch.teacher, "teacher", errors) : subject.teacher,
    coefficient: "coefficient" in patch ? coefficientValue(patch.coefficient, errors) : subject.coefficient,
    updatedAt: ctx.now().toISOString(),
  };
  if (title && subject.status === "ACTIVE" && duplicateTitle(workspace, subject.semesterId, title, subject.id)) {
    errors.push(err("title", "DUPLICATE_SUBJECT", "Une matière active porte déjà ce nom dans ce semestre."));
  }
  if (errors.length) return fail(errors);
  return commit(workspace, { subjects: workspace.subjects.map((candidate) => (candidate.id === subjectId ? next : candidate)) });
}

/** Archive or restore. Archiving never deletes chapters, grades or exam dates. */
export function setSubjectStatus(workspace: AcademicWorkspace, ctx: DomainContext, subjectId: string, status: RecordStatus): MutationResult {
  const subject = findSubject(workspace, subjectId);
  if (!subject) return fail([err("subjectId", "UNKNOWN_SUBJECT", "Matière introuvable.")]);
  if (subject.status === status) return { ok: true, workspace };
  if (status === "ACTIVE" && duplicateTitle(workspace, subject.semesterId, subject.title, subject.id)) {
    return fail([err("title", "DUPLICATE_SUBJECT", "Une matière active porte déjà ce nom : renommez-la avant de restaurer celle-ci.")]);
  }
  const next = { ...subject, status, updatedAt: ctx.now().toISOString() };
  return commit(workspace, { subjects: workspace.subjects.map((candidate) => (candidate.id === subjectId ? next : candidate)) });
}

export function addExamDate(workspace: AcademicWorkspace, ctx: DomainContext, subjectId: string, input: { label: unknown; on: unknown }): MutationResult {
  const subject = findSubject(workspace, subjectId);
  if (!subject) return fail([err("subjectId", "UNKNOWN_SUBJECT", "Matière introuvable.")]);
  const errors: ValidationError[] = [];
  const label = requiredTitle(input.label, "label", errors);
  if (!isDayKey(input.on)) errors.push(err("on", "INVALID_DATE", "Date d'examen invalide (AAAA-MM-JJ)."));
  if (errors.length) return fail(errors);
  const exam: ExamDate = { id: ctx.newId(), label, on: input.on as DayKey };
  const examDates = [...subject.examDates, exam].sort((a, b) => daysBetween(b.on, a.on));
  const next = { ...subject, examDates, updatedAt: ctx.now().toISOString() };
  return commit(workspace, { subjects: workspace.subjects.map((candidate) => (candidate.id === subjectId ? next : candidate)) });
}

export function removeExamDate(workspace: AcademicWorkspace, ctx: DomainContext, subjectId: string, examId: string): MutationResult {
  const subject = findSubject(workspace, subjectId);
  if (!subject) return fail([err("subjectId", "UNKNOWN_SUBJECT", "Matière introuvable.")]);
  if (!subject.examDates.some((exam) => exam.id === examId)) return fail([err("examId", "UNKNOWN_EXAM", "Examen introuvable.")]);
  const next = { ...subject, examDates: subject.examDates.filter((exam) => exam.id !== examId), updatedAt: ctx.now().toISOString() };
  return commit(workspace, { subjects: workspace.subjects.map((candidate) => (candidate.id === subjectId ? next : candidate)) });
}

// ---------------------------------------------------------------------------
// Chapters
// ---------------------------------------------------------------------------

export function addChapter(workspace: AcademicWorkspace, ctx: DomainContext, subjectId: string, input: { title: unknown }): MutationResult {
  const subject = findSubject(workspace, subjectId);
  if (!subject) return fail([err("subjectId", "UNKNOWN_SUBJECT", "Matière introuvable.")]);
  const errors: ValidationError[] = [];
  const title = requiredTitle(input.title, "title", errors);
  if (errors.length) return fail(errors);
  const siblings = chaptersOf(workspace, subjectId);
  const order = siblings.length ? siblings[siblings.length - 1].order + 1 : 1;
  const chapter: Chapter = { id: ctx.newId(), subjectId, title, order, progress: "NOT_STARTED", notions: [] };
  return commit(workspace, { chapters: [...workspace.chapters, chapter] });
}

export function setChapterProgress(workspace: AcademicWorkspace, chapterId: string, progress: ChapterProgress): MutationResult {
  if (!CHAPTER_PROGRESS.includes(progress)) return fail([err("progress", "INVALID_PROGRESS", "État de progression inconnu.")]);
  const chapter = workspace.chapters.find((candidate) => candidate.id === chapterId);
  if (!chapter) return fail([err("chapterId", "UNKNOWN_CHAPTER", "Chapitre introuvable.")]);
  if (chapter.progress === progress) return { ok: true, workspace };
  return commit(workspace, { chapters: workspace.chapters.map((candidate) => (candidate.id === chapterId ? { ...candidate, progress } : candidate)) });
}

export const MAX_NOTIONS_PER_CHAPTER = 30;
const MAX_NOTION_CHARS = 80;

/**
 * Replaces the key notions of a chapter. Accepts an array or a comma/semicolon/newline
 * separated string; trims, collapses spaces and removes case-insensitive duplicates.
 */
export function setChapterNotions(workspace: AcademicWorkspace, chapterId: string, input: unknown): MutationResult {
  const chapter = workspace.chapters.find((candidate) => candidate.id === chapterId);
  if (!chapter) return fail([err("chapterId", "UNKNOWN_CHAPTER", "Chapitre introuvable.")]);
  const raw = Array.isArray(input) ? input : typeof input === "string" ? input.split(/[,;\n]/) : null;
  if (raw === null) return fail([err("notions", "INVALID_NOTIONS", "Liste de notions invalide.")]);
  const notions: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const notion = cleanText(item);
    if (!notion) continue;
    if (notion.length > MAX_NOTION_CHARS) return fail([err("notions", "NOTION_TOO_LONG", `Une notion dépasse ${MAX_NOTION_CHARS} caractères.`)]);
    const key = notion.toLocaleLowerCase("fr");
    if (seen.has(key)) continue;
    seen.add(key);
    notions.push(notion);
  }
  if (notions.length > MAX_NOTIONS_PER_CHAPTER) return fail([err("notions", "TOO_MANY_NOTIONS", `Au plus ${MAX_NOTIONS_PER_CHAPTER} notions par chapitre.`)]);
  if (notions.length === chapter.notions.length && notions.every((notion, index) => notion === chapter.notions[index])) return { ok: true, workspace };
  return commit(workspace, { chapters: workspace.chapters.map((candidate) => (candidate.id === chapterId ? { ...candidate, notions } : candidate)) });
}

export function chaptersOf(workspace: AcademicWorkspace, subjectId: string): Chapter[] {
  return workspace.chapters.filter((chapter) => chapter.subjectId === subjectId).sort((a, b) => a.order - b.order);
}

export type ChapterSummary = Readonly<{ total: number } & Record<ChapterProgress, number>>;

/** Declared course progression. This is not, and must not be displayed as, mastery. */
export function chapterSummary(workspace: AcademicWorkspace, subjectId: string): ChapterSummary {
  const summary: Record<ChapterProgress, number> = { NOT_STARTED: 0, SEEN_IN_CLASS: 0, STUDIED: 0, REVIEWED: 0 };
  const chapters = chaptersOf(workspace, subjectId);
  for (const chapter of chapters) summary[chapter.progress] += 1;
  return { total: chapters.length, ...summary };
}

// ---------------------------------------------------------------------------
// Document links — the document stays owned by the Learning Studio; only its id is kept.
// ---------------------------------------------------------------------------

const MAX_DOCUMENT_ID = 200;

function chapterOfSubject(workspace: AcademicWorkspace, subjectId: string, chapterId: string | null | undefined, errors: ValidationError[]): string | null {
  if (chapterId === null || chapterId === undefined || chapterId === "") return null;
  const chapter = workspace.chapters.find((candidate) => candidate.id === chapterId);
  if (!chapter || chapter.subjectId !== subjectId) {
    errors.push(err("chapterId", "UNKNOWN_CHAPTER", "Ce chapitre n'appartient pas à la matière."));
    return null;
  }
  return chapter.id;
}

export function linkDocument(
  workspace: AcademicWorkspace,
  ctx: DomainContext,
  input: { subjectId: string; chapterId?: string | null; documentId: unknown; documentTitle: unknown },
): MutationResult {
  const errors: ValidationError[] = [];
  if (!findSubject(workspace, input.subjectId)) return fail([err("subjectId", "UNKNOWN_SUBJECT", "Matière introuvable.")]);
  const documentId = typeof input.documentId === "string" ? input.documentId.trim() : "";
  if (!documentId || documentId.length > MAX_DOCUMENT_ID) errors.push(err("documentId", "INVALID_DOCUMENT", "Document invalide."));
  const documentTitle = requiredTitle(input.documentTitle, "documentTitle", errors);
  const chapterId = chapterOfSubject(workspace, input.subjectId, input.chapterId, errors);
  if (documentId && workspace.documentLinks.some((link) => link.subjectId === input.subjectId && link.documentId === documentId)) {
    errors.push(err("documentId", "DUPLICATE_LINK", "Ce document est déjà rattaché à cette matière."));
  }
  if (errors.length) return fail(errors);
  const link: DocumentLink = { id: ctx.newId(), subjectId: input.subjectId, chapterId, documentId, documentTitle, linkedAt: ctx.now().toISOString() };
  return commit(workspace, { documentLinks: [...workspace.documentLinks, link] });
}

export function setDocumentLinkChapter(workspace: AcademicWorkspace, linkId: string, chapterId: string | null): MutationResult {
  const link = workspace.documentLinks.find((candidate) => candidate.id === linkId);
  if (!link) return fail([err("linkId", "UNKNOWN_LINK", "Rattachement introuvable.")]);
  const errors: ValidationError[] = [];
  const next = chapterOfSubject(workspace, link.subjectId, chapterId, errors);
  if (errors.length) return fail(errors);
  if (next === link.chapterId) return { ok: true, workspace };
  return commit(workspace, { documentLinks: workspace.documentLinks.map((candidate) => (candidate.id === linkId ? { ...candidate, chapterId: next } : candidate)) });
}

/** Removes the link only. The document itself is never touched. */
export function unlinkDocument(workspace: AcademicWorkspace, linkId: string): MutationResult {
  if (!workspace.documentLinks.some((link) => link.id === linkId)) return fail([err("linkId", "UNKNOWN_LINK", "Rattachement introuvable.")]);
  return commit(workspace, { documentLinks: workspace.documentLinks.filter((link) => link.id !== linkId) });
}

/** Links of a subject, whole-subject links first, then by chapter order, then by title. */
export function documentLinksOf(workspace: AcademicWorkspace, subjectId: string): DocumentLink[] {
  const order = new Map(chaptersOf(workspace, subjectId).map((chapter) => [chapter.id, chapter.order]));
  return workspace.documentLinks
    .filter((link) => link.subjectId === subjectId)
    .sort(
      (a, b) =>
        (a.chapterId === null ? 0 : order.get(a.chapterId) ?? Number.MAX_SAFE_INTEGER) -
          (b.chapterId === null ? 0 : order.get(b.chapterId) ?? Number.MAX_SAFE_INTEGER) || a.documentTitle.localeCompare(b.documentTitle, "fr"),
    );
}

// ---------------------------------------------------------------------------
// Grades and averages
// ---------------------------------------------------------------------------

export type GradeInput = {
  subjectId: string;
  label: unknown;
  value: unknown;
  outOf: unknown;
  weight?: unknown;
  kind: GradeKind;
  recordedOn: unknown;
};

export function recordGrade(workspace: AcademicWorkspace, ctx: DomainContext, input: GradeInput): MutationResult {
  const errors: ValidationError[] = [];
  if (!findSubject(workspace, input.subjectId)) errors.push(err("subjectId", "UNKNOWN_SUBJECT", "Matière introuvable."));
  const label = requiredTitle(input.label, "label", errors);
  const outOf = Number(input.outOf);
  const value = Number(input.value);
  const outOfValid = Number.isFinite(outOf) && outOf > 0 && outOf <= 1000;
  if (!outOfValid) errors.push(err("outOf", "INVALID_OUT_OF", "Le barème de la note doit être positif."));
  if (!Number.isFinite(value) || value < 0 || (outOfValid && value > outOf)) {
    errors.push(err("value", "INVALID_VALUE", "La note doit être comprise entre 0 et son barème."));
  }
  let weight: number | null = null;
  if (input.weight !== null && input.weight !== undefined && input.weight !== "") {
    weight = Number(input.weight);
    if (!Number.isFinite(weight) || weight <= 0 || weight > 1000) {
      errors.push(err("weight", "INVALID_WEIGHT", "Le poids doit être positif."));
      weight = null;
    }
  }
  if (input.kind !== "OFFICIAL" && input.kind !== "ESTIMATED") errors.push(err("kind", "INVALID_KIND", "Type de note inconnu."));
  if (!isDayKey(input.recordedOn)) errors.push(err("recordedOn", "INVALID_DATE", "Date invalide (AAAA-MM-JJ)."));
  if (errors.length) return fail(errors);
  const grade: Grade = { id: ctx.newId(), subjectId: input.subjectId, label, value, outOf, weight, kind: input.kind, recordedOn: input.recordedOn as DayKey };
  return commit(workspace, { grades: [...workspace.grades, grade] });
}

/** Correction of a grade typed by the learner. The UI must confirm before calling. */
export function removeGrade(workspace: AcademicWorkspace, gradeId: string): MutationResult {
  if (!workspace.grades.some((grade) => grade.id === gradeId)) return fail([err("gradeId", "UNKNOWN_GRADE", "Note introuvable.")]);
  return commit(workspace, { grades: workspace.grades.filter((grade) => grade.id !== gradeId) });
}

const round2 = (value: number) => Math.round(value * 100) / 100;

export function subjectAverage(workspace: AcademicWorkspace, subjectId: string, kinds: readonly GradeKind[] = ["OFFICIAL"]): AverageResult {
  if (!findSubject(workspace, subjectId)) return { status: "NOT_COMPUTABLE", reason: "UNKNOWN_SUBJECT", detail: "Matière introuvable." };
  const { scale, gradeWeighting } = workspace.rules;
  if (scale === null || gradeWeighting === null) {
    return { status: "NOT_COMPUTABLE", reason: "GRADING_RULES_NOT_CONFIGURED", detail: "Renseignez le barème et le mode de pondération dans les règles de notation." };
  }
  const grades = workspace.grades.filter((grade) => grade.subjectId === subjectId && kinds.includes(grade.kind));
  if (grades.length === 0) return { status: "NOT_COMPUTABLE", reason: "NO_GRADES", detail: "Aucune note de ce type." };
  if (gradeWeighting === "EXPLICIT_WEIGHTS" && grades.some((grade) => grade.weight === null)) {
    return { status: "NOT_COMPUTABLE", reason: "MISSING_GRADE_WEIGHT", detail: "Au moins une note n'a pas de poids : la moyenne pondérée n'est pas calculable." };
  }
  let weighted = 0;
  let totalWeight = 0;
  for (const grade of grades) {
    const weight = gradeWeighting === "EQUAL_WEIGHTS" ? 1 : (grade.weight as number);
    weighted += (grade.value / grade.outOf) * scale * weight;
    totalWeight += weight;
  }
  return {
    status: "COMPUTED",
    value: round2(weighted / totalWeight),
    scale,
    gradeCount: grades.length,
    kinds: [...new Set(grades.map((grade) => grade.kind))],
  };
}

export function semesterAverage(workspace: AcademicWorkspace, semesterId: string, kinds: readonly GradeKind[] = ["OFFICIAL"]): SemesterAverageResult {
  if (!workspace.semesters.some((semester) => semester.id === semesterId)) {
    return { status: "NOT_COMPUTABLE", reason: "UNKNOWN_SEMESTER", detail: "Semestre introuvable." };
  }
  const subjects = workspace.subjects.filter((subject) => subject.semesterId === semesterId && subject.status === "ACTIVE");
  const included: { subject: Subject; average: number; scale: number }[] = [];
  const ungraded: string[] = [];
  for (const subject of subjects) {
    const average = subjectAverage(workspace, subject.id, kinds);
    if (average.status === "COMPUTED") included.push({ subject, average: average.value, scale: average.scale });
    else if (average.reason === "NO_GRADES") ungraded.push(subject.id);
    else return { status: "NOT_COMPUTABLE", reason: average.reason, detail: `${subject.title} : ${average.detail}`, subjectIds: [subject.id] };
  }
  if (included.length === 0) return { status: "NOT_COMPUTABLE", reason: "NO_GRADES", detail: "Aucune matière notée dans ce semestre." };
  const missingCoefficient = included.filter(({ subject }) => subject.coefficient === null).map(({ subject }) => subject.id);
  if (missingCoefficient.length) {
    return {
      status: "NOT_COMPUTABLE",
      reason: "MISSING_SUBJECT_COEFFICIENT",
      detail: "Des matières notées n'ont pas de coefficient renseigné.",
      subjectIds: missingCoefficient,
    };
  }
  let weighted = 0;
  let totalCoefficient = 0;
  for (const { subject, average } of included) {
    weighted += average * (subject.coefficient as number);
    totalCoefficient += subject.coefficient as number;
  }
  return {
    status: "COMPUTED",
    value: round2(weighted / totalCoefficient),
    scale: included[0].scale,
    includedSubjectIds: included.map(({ subject }) => subject.id),
    ungradedSubjectIds: ungraded,
    kinds: [...new Set(workspace.grades.filter((grade) => included.some(({ subject }) => subject.id === grade.subjectId) && kinds.includes(grade.kind)).map((grade) => grade.kind))],
  };
}

// ---------------------------------------------------------------------------
// Priorities — explainable heuristic, documented in
// docs/architecture/decisions/ADR-0005_ACADEMIC_MANAGEMENT_DOMAIN.md.
// ---------------------------------------------------------------------------

export type PriorityOptions = { semesterId?: string; horizonDays?: number };

export function nextExam(subject: Subject, today: DayKey): ExamDate | null {
  return subject.examDates.filter((exam) => daysBetween(today, exam.on) >= 0).sort((a, b) => daysBetween(b.on, a.on))[0] ?? null;
}

export function prioritizeSubjects(workspace: AcademicWorkspace, today: DayKey, options: PriorityOptions = {}): SubjectPriority[] {
  const horizon = options.horizonDays ?? 30;
  const subjects = workspace.subjects.filter(
    (subject) => subject.status === "ACTIVE" && (options.semesterId === undefined || subject.semesterId === options.semesterId),
  );
  const knownCoefficients = subjects.map((subject) => subject.coefficient).filter((value): value is number => value !== null);
  const maxCoefficient = knownCoefficients.length >= 2 ? Math.max(...knownCoefficients) : null;

  const priorities = subjects.map((subject): SubjectPriority => {
    const reasons: PriorityReason[] = [];
    const exam = nextExam(subject, today);
    const days = exam ? daysBetween(today, exam.on) : null;
    if (exam && days !== null && days <= horizon) {
      const points = 10 + Math.round(40 * (1 - days / horizon));
      reasons.push({ code: "EXAM_SOON", points, detail: days === 0 ? `${exam.label} aujourd'hui` : `${exam.label} dans ${days} jour${days > 1 ? "s" : ""}` });
    }
    const { passThreshold } = workspace.rules;
    if (passThreshold !== null) {
      const average = subjectAverage(workspace, subject.id, ["OFFICIAL", "ESTIMATED"]);
      if (average.status === "COMPUTED" && average.value < passThreshold) {
        reasons.push({ code: "AT_RISK_AVERAGE", points: 30, detail: `Moyenne ${average.value}/${average.scale} sous le seuil ${passThreshold}` });
      }
    }
    const chapters = chapterSummary(workspace, subject.id);
    const notReviewed = chapters.total - chapters.REVIEWED;
    if (chapters.total > 0 && notReviewed > 0) {
      reasons.push({
        code: "UNREVIEWED_CHAPTERS",
        points: Math.round((20 * notReviewed) / chapters.total),
        detail: `${notReviewed} chapitre${notReviewed > 1 ? "s" : ""} sur ${chapters.total} non révisé${notReviewed > 1 ? "s" : ""}`,
      });
    }
    if (maxCoefficient !== null && subject.coefficient !== null) {
      reasons.push({ code: "HIGH_COEFFICIENT", points: Math.round((10 * subject.coefficient) / maxCoefficient), detail: `Coefficient ${subject.coefficient}` });
    }
    return {
      subjectId: subject.id,
      title: subject.title,
      score: reasons.reduce((total, reason) => total + reason.points, 0),
      reasons,
      nextExam: exam,
      daysUntilNextExam: days,
    };
  });

  return priorities.sort(
    (a, b) =>
      b.score - a.score ||
      (a.daysUntilNextExam ?? Number.POSITIVE_INFINITY) - (b.daysUntilNextExam ?? Number.POSITIVE_INFINITY) ||
      a.title.localeCompare(b.title, "fr"),
  );
}

// ---------------------------------------------------------------------------
// Search and filters
// ---------------------------------------------------------------------------

export function searchSubjects(
  workspace: AcademicWorkspace,
  filter: { query?: string; semesterId?: string; includeArchived?: boolean } = {},
): Subject[] {
  const query = cleanText(filter.query ?? "").toLocaleLowerCase("fr");
  return workspace.subjects
    .filter((subject) => filter.includeArchived || subject.status === "ACTIVE")
    .filter((subject) => filter.semesterId === undefined || subject.semesterId === filter.semesterId)
    .filter((subject) => {
      if (!query) return true;
      return [subject.title, subject.code, subject.domain, subject.teacher].some((value) => value?.toLocaleLowerCase("fr").includes(query));
    })
    .sort((a, b) => a.title.localeCompare(b.title, "fr"));
}
