/**
 * Chapter practice sessions, the evidence they produce and an explainable mastery estimate
 * (MASTER PROMPT §13, §16, §17, §19, §24). Framework-independent; subjects, chapters and
 * documents are referenced by opaque ids only.
 *
 * Invariants:
 * - The expected answer, the hints and the grading rubric of every item are fixed when the
 *   session starts, before any answer.
 * - An answer, once submitted, cannot be changed. Hints can only be taken before answering.
 * - Every answered item counts: abandoning a session still records the answers given.
 * - A contested correction is recorded separately; it never changes the score by itself.
 * - Multiple-choice answers show recognition and open answers show explanation; neither shows
 *   application, so the estimate is capped. A chapter without evidence stays NOT_EVALUATED.
 */

/** v2 (2026-11-30): open items, graded hints, rubric grading, contests. v1 is migrated. */
export const CHAPTER_MASTERY_SCHEMA_VERSION = 2 as const;
export const MASTERY_MODEL_VERSION = "chapter-mastery-v2" as const;

export type SourceRef = Readonly<{ documentId: string; pageNumber: number; passageId: string; quote: string }>;

export type ItemKind = "CHOICE" | "OPEN";
export type Skill = "RECOGNITION" | "EXPLANATION";

/** `key` is the normalised token matched in answers; `label` is the word shown to the learner. */
export type RubricTerm = Readonly<{ key: string; label: string }>;

export type OpenVerdict = "PASS" | "PARTIAL" | "FAIL";

export type OpenGrading = Readonly<{
  coverage: number;
  covered: readonly string[];
  missing: readonly string[];
  verdict: OpenVerdict;
}>;

export type PracticeItem = Readonly<{
  id: string;
  kind: ItemKind;
  prompt: string;
  /** CHOICE only; empty for OPEN. */
  choices: readonly string[];
  /** CHOICE: the right option. OPEN: the reference text from the source. Committed at start. */
  expected: string;
  /** OPEN only: key ideas expected in the explanation. */
  rubric: readonly RubricTerm[];
  /** Up to three hints, lightest first, committed at start. */
  hints: readonly string[];
  hintsUsed: number;
  sources: readonly SourceRef[];
  answer: string | null;
  correct: boolean | null;
  /** OPEN only, once answered. */
  grading: OpenGrading | null;
  /** Credit 0–1 after the hint penalty, once answered. */
  credit: number | null;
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

export type SkillTally = Readonly<{ items: number; credit: number; hintsUsed: number }>;

export type ChapterEvidence = Readonly<{
  id: string;
  sessionId: string;
  subjectId: string;
  chapterId: string;
  createdAt: string;
  kind: "CHAPTER_PRACTICE";
  evaluationMethod: "DETERMINISTIC";
  assistance: "NONE" | "HINTS";
  complete: boolean;
  itemCount: number;
  /** Items with full credit (right choice / PASS without hints). */
  correctCount: number;
  /** Sum of item credits, 2 decimals. */
  credit: number;
  hintsUsed: number;
  skills: Readonly<Record<Skill, SkillTally>>;
  questionIds: readonly string[];
  sourceDocumentIds: readonly string[];
}>;

export type GradingContest = Readonly<{
  id: string;
  sessionId: string;
  itemId: string;
  chapterId: string;
  createdAt: string;
  reason: string;
}>;

export type ChapterMasteryStore = Readonly<{
  schemaVersion: typeof CHAPTER_MASTERY_SCHEMA_VERSION;
  revision: number;
  sessions: readonly PracticeSession[];
  evidence: readonly ChapterEvidence[];
  contests: readonly GradingContest[];
}>;

/**
 * Scale of MASTER PROMPT §15. AUTONOMOUS_APPLICATION and TRANSFER_DEMONSTRATED exist in the
 * scale but cannot be reached without application evidence.
 */
export type MasteryLevel = "NOT_EVALUATED" | "DISCOVERY" | "ACQUIRING" | "PARTIAL_UNDERSTANDING" | "AUTONOMOUS_APPLICATION" | "TRANSFER_DEMONSTRATED";

export type MasteryConfidence = "NONE" | "LOW" | "MEDIUM" | "HIGH";

export type SkillSummary = Readonly<{ items: number; score: number | null }>;

export type MasteryEstimate = Readonly<{
  modelVersion: typeof MASTERY_MODEL_VERSION;
  level: MasteryLevel;
  /** Credit over the most recent sessions, 0–1; null when not evaluated. */
  recentScore: number | null;
  answeredItems: number;
  correctItems: number;
  sessions: number;
  distinctDays: number;
  retained: boolean;
  /** An open explanation passed without hints in at least one session (≥ 2 open items, ≥ 80 %). */
  explanationDemonstrated: boolean;
  skills: Readonly<Record<Skill, SkillSummary>>;
  hintsUsed: number;
  contests: number;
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
