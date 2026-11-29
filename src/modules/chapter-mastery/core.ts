import {
  CHAPTER_MASTERY_SCHEMA_VERSION,
  MASTERY_MODEL_VERSION,
  type ChapterEvidence,
  type ChapterMasteryStore,
  type DomainContext,
  type MasteryConfidence,
  type MasteryEstimate,
  type MasteryLevel,
  type PracticeItem,
  type PracticeSession,
  type SessionResult,
  type SourceRef,
} from "./types.ts";

export function emptyStore(): ChapterMasteryStore {
  return { schemaVersion: CHAPTER_MASTERY_SCHEMA_VERSION, revision: 0, sessions: [], evidence: [] };
}

const fail = (code: string, message: string): SessionResult => ({ ok: false, error: { code, message } });

function withSession(store: ChapterMasteryStore, session: PracticeSession, evidence: ChapterEvidence | null): SessionResult {
  return {
    ok: true,
    session,
    evidence,
    store: {
      ...store,
      revision: store.revision + 1,
      sessions: store.sessions.some((candidate) => candidate.id === session.id)
        ? store.sessions.map((candidate) => (candidate.id === session.id ? session : candidate))
        : [...store.sessions, session],
      evidence: evidence ? [...store.evidence, evidence] : store.evidence,
    },
  };
}

export function activeSession(store: ChapterMasteryStore, subjectId: string, chapterId: string): PracticeSession | null {
  return store.sessions.find((session) => session.status === "IN_PROGRESS" && session.subjectId === subjectId && session.chapterId === chapterId) ?? null;
}

export type NewItem = Readonly<{ id: string; prompt: string; choices: readonly string[]; expected: string; sources: readonly SourceRef[] }>;

const MAX_ITEMS = 20;

/** Starts a session. The expected answers are committed here, before any answer exists. */
export function startSession(
  store: ChapterMasteryStore,
  ctx: DomainContext,
  input: { subjectId: string; chapterId: string; generator: string; items: readonly NewItem[] },
): SessionResult {
  if (!input.subjectId || !input.chapterId) return fail("INVALID_TARGET", "Matière ou chapitre manquant.");
  const existing = activeSession(store, input.subjectId, input.chapterId);
  if (existing) return fail("ACTIVE_SESSION", "Une séance est déjà en cours pour ce chapitre : reprenez-la ou abandonnez-la.");
  if (input.items.length === 0 || input.items.length > MAX_ITEMS) return fail("INVALID_ITEMS", `Une séance comporte entre 1 et ${MAX_ITEMS} questions.`);
  const ids = new Set<string>();
  for (const item of input.items) {
    const unique = new Set(item.choices);
    if (!item.id || ids.has(item.id)) return fail("INVALID_ITEMS", "Identifiants de questions invalides ou en double.");
    if (!item.prompt.trim()) return fail("INVALID_ITEMS", "Question sans énoncé.");
    if (item.choices.length < 2 || item.choices.length > 6 || unique.size !== item.choices.length) return fail("INVALID_ITEMS", "Chaque question doit proposer de 2 à 6 réponses distinctes.");
    if (!unique.has(item.expected)) return fail("INVALID_ITEMS", "La bonne réponse doit faire partie des choix proposés.");
    ids.add(item.id);
  }
  const session: PracticeSession = {
    id: ctx.newId(),
    subjectId: input.subjectId,
    chapterId: input.chapterId,
    generator: input.generator,
    status: "IN_PROGRESS",
    startedAt: ctx.now().toISOString(),
    endedAt: null,
    items: input.items.map(
      (item): PracticeItem => ({ ...item, choices: [...item.choices], sources: [...item.sources], answer: null, correct: null, answeredAt: null }),
    ),
  };
  return withSession(store, session, null);
}

function evidenceFor(ctx: DomainContext, session: PracticeSession, complete: boolean): ChapterEvidence | null {
  const answered = session.items.filter((item) => item.answer !== null);
  if (answered.length === 0) return null;
  return {
    id: ctx.newId(),
    sessionId: session.id,
    subjectId: session.subjectId,
    chapterId: session.chapterId,
    createdAt: ctx.now().toISOString(),
    kind: "CHAPTER_QUIZ",
    skill: "RECOGNITION",
    evaluationMethod: "DETERMINISTIC_CHOICE",
    assistance: "NONE",
    complete,
    itemCount: answered.length,
    correctCount: answered.filter((item) => item.correct).length,
    questionIds: answered.map((item) => item.id),
    sourceDocumentIds: [...new Set(answered.flatMap((item) => item.sources.map((source) => source.documentId)))],
  };
}

/** Records an answer, graded deterministically. Answering the last item completes the session. */
export function answerItem(store: ChapterMasteryStore, ctx: DomainContext, sessionId: string, itemId: string, answer: string): SessionResult {
  const session = store.sessions.find((candidate) => candidate.id === sessionId);
  if (!session) return fail("UNKNOWN_SESSION", "Séance introuvable.");
  if (session.status !== "IN_PROGRESS") return fail("SESSION_ENDED", "Cette séance est terminée.");
  const item = session.items.find((candidate) => candidate.id === itemId);
  if (!item) return fail("UNKNOWN_ITEM", "Question introuvable.");
  if (item.answer !== null) return fail("ALREADY_ANSWERED", "Une réponse validée ne peut pas être modifiée.");
  if (!item.choices.includes(answer)) return fail("INVALID_ANSWER", "Choisissez l'une des réponses proposées.");
  const now = ctx.now().toISOString();
  const items = session.items.map((candidate) => (candidate.id === itemId ? { ...candidate, answer, correct: answer === candidate.expected, answeredAt: now } : candidate));
  const done = items.every((candidate) => candidate.answer !== null);
  const next: PracticeSession = { ...session, items, status: done ? "COMPLETED" : "IN_PROGRESS", endedAt: done ? now : null };
  return withSession(store, next, done ? evidenceFor(ctx, next, true) : null);
}

/** Ends a session early. Answers already given are still recorded as evidence. */
export function abandonSession(store: ChapterMasteryStore, ctx: DomainContext, sessionId: string): SessionResult {
  const session = store.sessions.find((candidate) => candidate.id === sessionId);
  if (!session) return fail("UNKNOWN_SESSION", "Séance introuvable.");
  if (session.status !== "IN_PROGRESS") return fail("SESSION_ENDED", "Cette séance est terminée.");
  const next: PracticeSession = { ...session, status: "ABANDONED", endedAt: ctx.now().toISOString() };
  return withSession(store, next, evidenceFor(ctx, next, false));
}

export function chapterEvidence(store: ChapterMasteryStore, chapterId: string): ChapterEvidence[] {
  return store.evidence.filter((item) => item.chapterId === chapterId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

// ---------------------------------------------------------------------------
// Mastery estimate — chapter-mastery-v1, documented in ADR-0006.
// ---------------------------------------------------------------------------

export const RECENT_SESSIONS = 3;
export const SUCCESS_THRESHOLD = 0.8;
export const ACQUIRING_THRESHOLD = 0.5;
export const RETENTION_DAYS = 7;

export const MASTERY_LABELS: Record<MasteryLevel, string> = {
  NOT_EVALUATED: "Non évalué",
  DISCOVERY: "Découverte",
  ACQUIRING: "En acquisition",
  PARTIAL_UNDERSTANDING: "Compréhension partielle",
  AUTONOMOUS_APPLICATION: "Application autonome",
  TRANSFER_DEMONSTRATED: "Transfert démontré",
};

export const CONFIDENCE_LABELS: Record<MasteryConfidence, string> = { NONE: "aucune", LOW: "faible", MEDIUM: "moyenne", HIGH: "élevée" };

const RECOGNITION_CEILING =
  "Questions à choix multiples uniquement : elles montrent que vous reconnaissez les notions, pas que vous savez les appliquer. L'estimation ne dépasse donc pas « Compréhension partielle ».";

const accuracyOf = (items: readonly ChapterEvidence[]) => {
  const answered = items.reduce((total, item) => total + item.itemCount, 0);
  return answered === 0 ? 0 : items.reduce((total, item) => total + item.correctCount, 0) / answered;
};

const percent = (value: number) => `${Math.round(value * 100)} %`;

export function estimateMastery(evidence: readonly ChapterEvidence[]): MasteryEstimate {
  const ordered = [...evidence].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (ordered.length === 0) {
    return {
      modelVersion: MASTERY_MODEL_VERSION,
      level: "NOT_EVALUATED",
      recentAccuracy: null,
      answeredItems: 0,
      correctItems: 0,
      sessions: 0,
      distinctDays: 0,
      retained: false,
      confidence: "NONE",
      reasons: ["Aucune séance réalisée sur ce chapitre."],
      ceiling: null,
      lastPracticedAt: null,
    };
  }
  const answeredItems = ordered.reduce((total, item) => total + item.itemCount, 0);
  const correctItems = ordered.reduce((total, item) => total + item.correctCount, 0);
  const recent = ordered.slice(-RECENT_SESSIONS);
  const recentAccuracy = Math.round(accuracyOf(recent) * 100) / 100;
  const level: MasteryLevel = recentAccuracy >= SUCCESS_THRESHOLD ? "PARTIAL_UNDERSTANDING" : recentAccuracy >= ACQUIRING_THRESHOLD ? "ACQUIRING" : "DISCOVERY";
  const successes = ordered.filter((item) => item.itemCount > 0 && item.correctCount / item.itemCount >= SUCCESS_THRESHOLD);
  const firstSuccess = successes[0] ? Date.parse(successes[0].createdAt) : null;
  const retained = firstSuccess !== null && successes.some((item) => Date.parse(item.createdAt) - firstSuccess >= RETENTION_DAYS * 86_400_000);
  const distinctDays = new Set(ordered.map((item) => item.createdAt.slice(0, 10))).size;
  const confidence: MasteryConfidence = answeredItems < 5 ? "LOW" : answeredItems < 15 || ordered.length < 2 ? "MEDIUM" : "HIGH";

  const reasons = [
    `${correctItems}/${answeredItems} bonnes réponses sur ${ordered.length} séance${ordered.length > 1 ? "s" : ""}.`,
    `${percent(recentAccuracy)} de réussite sur ${recent.length === 1 ? "la dernière séance" : `les ${recent.length} dernières séances`} (seuils : ${percent(ACQUIRING_THRESHOLD)} et ${percent(SUCCESS_THRESHOLD)}).`,
    retained
      ? `Réussite maintenue au moins ${RETENTION_DAYS} jours après une première réussite.`
      : `Rétention non démontrée : refaites une séance réussie au moins ${RETENTION_DAYS} jours après la première.`,
  ];
  if (ordered.some((item) => !item.complete)) reasons.push("Certaines séances ont été abandonnées : leurs réponses sont comptées.");
  if (confidence !== "HIGH") reasons.push("Peu de réponses : l'estimation reste incertaine.");

  return {
    modelVersion: MASTERY_MODEL_VERSION,
    level,
    recentAccuracy,
    answeredItems,
    correctItems,
    sessions: ordered.length,
    distinctDays,
    retained,
    confidence,
    reasons,
    ceiling: RECOGNITION_CEILING,
    lastPracticedAt: ordered[ordered.length - 1].createdAt,
  };
}
