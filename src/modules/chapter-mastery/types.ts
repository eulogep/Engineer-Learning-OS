/**
 * Chapter practice sessions, the evidence they produce and an explainable mastery estimate
 * (MASTER PROMPT §13, §16, §24). Framework-independent; subjects, chapters and documents are
 * referenced by opaque ids only.
 *
 * Invariants:
 * - The expected answer of every item is fixed when the session starts, before any answer.
 * - An answer, once submitted, cannot be changed.
 * - Every answered item counts: abandoning a session still records the answers given, so
 *   leaving after a mistake cannot hide it.
 * - Multiple-choice answers show recognition only. The estimate is capped accordingly and a
 *   chapter without evidence stays NOT_EVALUATED (never 0 %).
 */

export const CHAPTER_MASTERY_SCHEMA_VERSION = 1 as const;
export const MASTERY_MODEL_VERSION = "chapter-mastery-v1" as const;

export type SourceRef = Readonly<{ documentId: string; pageNumber: number; passageId: string; quote: string }>;

export type PracticeItem = Readonly<{
  id: string;
  prompt: string;
  choices: readonly string[];
  /** Committed at session start. */
  expected: string;
  sources: readonly SourceRef[];
  answer: string | null;
  correct: boolean | null;
  answeredAt: string | null;
}>;

export type SessionStatus = "IN_PROGRESS" | "COMPLETED" | "ABANDONED";

export type PracticeSession = Readonly<{
  id: string;
  subjectId: string;
  chapterId: string;
  /** Which generator produced the items, e.g. "learning-studio/chapter-source-quiz". */
  generator: string;
  status: SessionStatus;
  startedAt: string;
  endedAt: string | null;
  items: readonly PracticeItem[];
}>;

export type ChapterEvidence = Readonly<{
  id: string;
  sessionId: string;
  subjectId: string;
  chapterId: string;
  createdAt: string;
  kind: "CHAPTER_QUIZ";
  /** What a multiple-choice answer can show (MASTER PROMPT §16). */
  skill: "RECOGNITION";
  evaluationMethod: "DETERMINISTIC_CHOICE";
  assistance: "NONE";
  complete: boolean;
  itemCount: number;
  correctCount: number;
  questionIds: readonly string[];
  sourceDocumentIds: readonly string[];
}>;

export type ChapterMasteryStore = Readonly<{
  schemaVersion: typeof CHAPTER_MASTERY_SCHEMA_VERSION;
  revision: number;
  sessions: readonly PracticeSession[];
  evidence: readonly ChapterEvidence[];
}>;

/**
 * Scale of MASTER PROMPT §15. AUTONOMOUS_APPLICATION and TRANSFER_DEMONSTRATED exist in the
 * scale but cannot be reached from recognition-only evidence.
 */
export type MasteryLevel = "NOT_EVALUATED" | "DISCOVERY" | "ACQUIRING" | "PARTIAL_UNDERSTANDING" | "AUTONOMOUS_APPLICATION" | "TRANSFER_DEMONSTRATED";

export type MasteryConfidence = "NONE" | "LOW" | "MEDIUM" | "HIGH";

export type MasteryEstimate = Readonly<{
  modelVersion: typeof MASTERY_MODEL_VERSION;
  level: MasteryLevel;
  /** Accuracy over the most recent sessions, 0–1; null when not evaluated. */
  recentAccuracy: number | null;
  answeredItems: number;
  correctItems: number;
  sessions: number;
  distinctDays: number;
  retained: boolean;
  confidence: MasteryConfidence;
  reasons: readonly string[];
  ceiling: string | null;
  lastPracticedAt: string | null;
}>;

export type PracticeError = Readonly<{ code: string; message: string }>;

/** `evidence` is set when the operation ended the session and recorded its evidence. */
export type SessionResult =
  | { ok: true; store: ChapterMasteryStore; session: PracticeSession; evidence: ChapterEvidence | null }
  | { ok: false; error: PracticeError };

export type DomainContext = Readonly<{ newId: () => string; now: () => Date }>;
