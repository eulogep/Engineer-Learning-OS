/**
 * Academic management domain (MASTER PROMPT §10).
 *
 * Invariants:
 * - Grading rules belong to the learner. When they are not configured, averages are
 *   reported as NOT_COMPUTABLE rather than computed from invented rules.
 * - An OFFICIAL grade (imported from the institution) is never merged silently with an
 *   ESTIMATED grade (produced by the platform or declared as a guess).
 * - Chapter progression is declared course progression, never a mastery estimate.
 * - Archiving is reversible; nothing in this module deletes learner data.
 */

/**
 * v2 (2026-11-29) adds `documentLinks`; v3 (2026-11-29) adds `Chapter.notions`.
 * Older payloads are migrated on load and import.
 */
export const ACADEMIC_WORKSPACE_SCHEMA_VERSION = 3 as const;

/** Calendar day in the learner's own timezone, formatted YYYY-MM-DD. */
export type DayKey = string;

export type RecordStatus = "ACTIVE" | "ARCHIVED";

export type AcademicYear = Readonly<{
  id: string;
  label: string;
  startsOn: DayKey;
  endsOn: DayKey;
  status: RecordStatus;
}>;

export type Semester = Readonly<{
  id: string;
  yearId: string;
  label: string;
  startsOn: DayKey;
  endsOn: DayKey;
  status: RecordStatus;
}>;

export type ExamDate = Readonly<{
  id: string;
  label: string;
  on: DayKey;
}>;

export type Subject = Readonly<{
  id: string;
  semesterId: string;
  title: string;
  code: string | null;
  domain: string | null;
  teacher: string | null;
  /** Coefficient entered by the learner. null = unknown, never assumed to be 1. */
  coefficient: number | null;
  examDates: readonly ExamDate[];
  status: RecordStatus;
  createdAt: string;
  updatedAt: string;
}>;

export const CHAPTER_PROGRESS = ["NOT_STARTED", "SEEN_IN_CLASS", "STUDIED", "REVIEWED"] as const;
export type ChapterProgress = (typeof CHAPTER_PROGRESS)[number];

export type Chapter = Readonly<{
  id: string;
  subjectId: string;
  title: string;
  order: number;
  progress: ChapterProgress;
  /** Key notions entered by the learner; they drive source-grounded practice questions. */
  notions: readonly string[];
}>;

export type GradeKind = "OFFICIAL" | "ESTIMATED";

export type Grade = Readonly<{
  id: string;
  subjectId: string;
  label: string;
  value: number;
  outOf: number;
  /** Weight inside the subject. null = unknown. */
  weight: number | null;
  kind: GradeKind;
  recordedOn: DayKey;
}>;

/**
 * Link between a subject (optionally one of its chapters) and a document owned by another
 * module (the Learning Studio library). Only the opaque document id is stored: the document
 * itself is never copied. `documentTitle` is a display snapshot used when the document is no
 * longer available.
 */
export type DocumentLink = Readonly<{
  id: string;
  subjectId: string;
  chapterId: string | null;
  documentId: string;
  documentTitle: string;
  linkedAt: string;
}>;

export type GradeWeighting = "EXPLICIT_WEIGHTS" | "EQUAL_WEIGHTS";

/**
 * Rules supplied by the learner. Every field is optional on purpose: a missing rule
 * blocks the computation that depends on it instead of being replaced by a default.
 */
export type GradingRules = Readonly<{
  /** Scale averages are expressed on, e.g. 20 in the French system. */
  scale: number | null;
  gradeWeighting: GradeWeighting | null;
  /** Threshold on `scale` below which a subject is considered at risk. */
  passThreshold: number | null;
}>;

export type AcademicWorkspace = Readonly<{
  schemaVersion: typeof ACADEMIC_WORKSPACE_SCHEMA_VERSION;
  /** Incremented on every accepted change; used for optimistic concurrency. */
  revision: number;
  rules: GradingRules;
  years: readonly AcademicYear[];
  semesters: readonly Semester[];
  subjects: readonly Subject[];
  chapters: readonly Chapter[];
  grades: readonly Grade[];
  documentLinks: readonly DocumentLink[];
}>;

export type ValidationError = Readonly<{ field: string; code: string; message: string }>;

export type MutationResult = { ok: true; workspace: AcademicWorkspace } | { ok: false; errors: readonly ValidationError[] };

/** Injected so the domain stays deterministic in tests. */
export type DomainContext = Readonly<{
  newId: () => string;
  now: () => Date;
}>;

export type NotComputableReason =
  | "GRADING_RULES_NOT_CONFIGURED"
  | "NO_GRADES"
  | "MISSING_GRADE_WEIGHT"
  | "MISSING_SUBJECT_COEFFICIENT"
  | "UNKNOWN_SUBJECT"
  | "UNKNOWN_SEMESTER";

export type AverageResult =
  | Readonly<{
      status: "COMPUTED";
      value: number;
      scale: number;
      gradeCount: number;
      kinds: readonly GradeKind[];
    }>
  | Readonly<{ status: "NOT_COMPUTABLE"; reason: NotComputableReason; detail: string }>;

export type SemesterAverageResult =
  | Readonly<{
      status: "COMPUTED";
      value: number;
      scale: number;
      includedSubjectIds: readonly string[];
      /** Active subjects without grades of the requested kind: excluded, listed explicitly. */
      ungradedSubjectIds: readonly string[];
      kinds: readonly GradeKind[];
    }>
  | Readonly<{ status: "NOT_COMPUTABLE"; reason: NotComputableReason; detail: string; subjectIds?: readonly string[] }>;

export type PriorityReasonCode = "EXAM_SOON" | "AT_RISK_AVERAGE" | "UNREVIEWED_CHAPTERS" | "HIGH_COEFFICIENT";

export type PriorityReason = Readonly<{ code: PriorityReasonCode; points: number; detail: string }>;

export type SubjectPriority = Readonly<{
  subjectId: string;
  title: string;
  score: number;
  reasons: readonly PriorityReason[];
  nextExam: ExamDate | null;
  daysUntilNextExam: number | null;
}>;
