import {
  CHAPTER_MASTERY_SCHEMA_VERSION,
  MASTERY_MODEL_VERSION,
  type ChapterEvidence,
  type ChapterMasteryStore,
  type DomainContext,
  type GradingContest,
  type ItemKind,
  type MasteryConfidence,
  type MasteryEstimate,
  type MasteryLevel,
  type OpenGrading,
  type OpenVerdict,
  type PracticeItem,
  type PracticeSession,
  type RubricTerm,
  type SessionResult,
  type Skill,
  type SkillTally,
  type SourceRef,
} from "./types.ts";

export function emptyStore(): ChapterMasteryStore {
  return { schemaVersion: CHAPTER_MASTERY_SCHEMA_VERSION, revision: 0, sessions: [], evidence: [], contests: [] };
}

const fail = (code: string, message: string): SessionResult => ({ ok: false, error: { code, message } });
const round2 = (value: number) => Math.round(value * 100) / 100;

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

// ---------------------------------------------------------------------------
// Answer normalisation for rubric matching. Mirrors the Learning Studio tokenizer
// (accents and case removed, simple plural stripping) so rubric keys produced by the
// composition match the learner's words. Kept here so the module stays independent.
// ---------------------------------------------------------------------------

export function answerTokens(text: string): Set<string> {
  const normalized = text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[’']/g, " ");
  return new Set(
    (normalized.match(/[a-z0-9/.]+/g) ?? [])
      .map((token) => token.replace(/^[./]+|[./]+$/g, ""))
      .filter((token) => token.length > 1)
      .map((token) => (token.length > 4 ? token.replace(/(?:s|x)$/, "") : token)),
  );
}

export const OPEN_PASS = 0.75;
export const OPEN_PARTIAL = 0.4;
export const MAX_HINTS = 3;
/** Credit kept after 0, 1, 2 or 3 hints (MASTER PROMPT §16: autonomy and hints). */
export const HINT_FACTORS = [1, 0.75, 0.5, 0.25] as const;
const MAX_ANSWER_CHARS = 2000;

export function gradeOpenAnswer(rubric: readonly RubricTerm[], answer: string): OpenGrading {
  const said = answerTokens(answer);
  const covered = rubric.filter((term) => said.has(term.key));
  const coverage = rubric.length ? round2(covered.length / rubric.length) : 0;
  const verdict: OpenVerdict = coverage >= OPEN_PASS ? "PASS" : coverage >= OPEN_PARTIAL ? "PARTIAL" : "FAIL";
  return { coverage, covered: covered.map((term) => term.label), missing: rubric.filter((term) => !said.has(term.key)).map((term) => term.label), verdict };
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export type NewItem = Readonly<{
  id: string;
  kind?: ItemKind;
  prompt: string;
  choices: readonly string[];
  expected: string;
  rubric?: readonly RubricTerm[];
  hints?: readonly string[];
  sources: readonly SourceRef[];
}>;

const MAX_ITEMS = 20;

function invalidItem(item: NewItem): string | null {
  if (!item.prompt.trim()) return "Question sans énoncé.";
  if ((item.hints?.length ?? 0) > MAX_HINTS) return `Au plus ${MAX_HINTS} indices par question.`;
  if ((item.kind ?? "CHOICE") === "OPEN") {
    if (item.choices.length !== 0) return "Une question ouverte ne propose pas de choix.";
    if (!item.expected.trim()) return "Une question ouverte doit avoir un texte de référence.";
    if (!item.rubric || item.rubric.length < 2 || new Set(item.rubric.map((term) => term.key)).size !== item.rubric.length) {
      return "Une question ouverte doit avoir une grille d'au moins deux idées distinctes.";
    }
    return null;
  }
  const unique = new Set(item.choices);
  if (item.choices.length < 2 || item.choices.length > 6 || unique.size !== item.choices.length) return "Chaque question doit proposer de 2 à 6 réponses distinctes.";
  if (!unique.has(item.expected)) return "La bonne réponse doit faire partie des choix proposés.";
  return null;
}

/** Starts a session. Expected answers, hints and rubrics are committed here, before any answer. */
export function startSession(
  store: ChapterMasteryStore,
  ctx: DomainContext,
  input: { subjectId: string; chapterId: string; generator: string; items: readonly NewItem[] },
): SessionResult {
  if (!input.subjectId || !input.chapterId) return fail("INVALID_TARGET", "Matière ou chapitre manquant.");
  if (activeSession(store, input.subjectId, input.chapterId)) return fail("ACTIVE_SESSION", "Une séance est déjà en cours pour ce chapitre : reprenez-la ou arrêtez-la.");
  if (input.items.length === 0 || input.items.length > MAX_ITEMS) return fail("INVALID_ITEMS", `Une séance comporte entre 1 et ${MAX_ITEMS} questions.`);
  const ids = new Set<string>();
  for (const item of input.items) {
    if (!item.id || ids.has(item.id)) return fail("INVALID_ITEMS", "Identifiants de questions invalides ou en double.");
    const problem = invalidItem(item);
    if (problem) return fail("INVALID_ITEMS", problem);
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
      (item): PracticeItem => ({
        id: item.id,
        kind: item.kind ?? "CHOICE",
        prompt: item.prompt,
        choices: [...item.choices],
        expected: item.expected,
        rubric: [...(item.rubric ?? [])],
        hints: [...(item.hints ?? [])],
        hintsUsed: 0,
        sources: [...item.sources],
        answer: null,
        correct: null,
        grading: null,
        credit: null,
        answeredAt: null,
      }),
    ),
  };
  return withSession(store, session, null);
}

function findOpenItem(store: ChapterMasteryStore, sessionId: string, itemId: string): { session: PracticeSession; item: PracticeItem } | SessionResult {
  const session = store.sessions.find((candidate) => candidate.id === sessionId);
  if (!session) return fail("UNKNOWN_SESSION", "Séance introuvable.");
  const item = session.items.find((candidate) => candidate.id === itemId);
  if (!item) return fail("UNKNOWN_ITEM", "Question introuvable.");
  return { session, item };
}

/** Reveals the next hint of an unanswered item. Each hint lowers the credit of that item. */
export function revealHint(store: ChapterMasteryStore, sessionId: string, itemId: string): SessionResult {
  const found = findOpenItem(store, sessionId, itemId);
  if ("ok" in found) return found;
  const { session, item } = found;
  if (session.status !== "IN_PROGRESS") return fail("SESSION_ENDED", "Cette séance est terminée.");
  if (item.answer !== null) return fail("ALREADY_ANSWERED", "Les indices ne sont disponibles qu'avant de répondre.");
  if (item.hintsUsed >= item.hints.length) return fail("NO_MORE_HINTS", "Aucun autre indice pour cette question.");
  const next = { ...session, items: session.items.map((candidate) => (candidate.id === itemId ? { ...candidate, hintsUsed: candidate.hintsUsed + 1 } : candidate)) };
  return withSession(store, next, null);
}

function evidenceFor(ctx: DomainContext, session: PracticeSession, complete: boolean): ChapterEvidence | null {
  const answered = session.items.filter((item) => item.answer !== null);
  if (answered.length === 0) return null;
  const tally = (skill: Skill): SkillTally => {
    const items = answered.filter((item) => (item.kind === "OPEN" ? "EXPLANATION" : "RECOGNITION") === skill);
    return { items: items.length, credit: round2(items.reduce((total, item) => total + (item.credit ?? 0), 0)), hintsUsed: items.reduce((total, item) => total + item.hintsUsed, 0) };
  };
  const hintsUsed = answered.reduce((total, item) => total + item.hintsUsed, 0);
  return {
    id: ctx.newId(),
    sessionId: session.id,
    subjectId: session.subjectId,
    chapterId: session.chapterId,
    createdAt: ctx.now().toISOString(),
    kind: "CHAPTER_PRACTICE",
    evaluationMethod: "DETERMINISTIC",
    assistance: hintsUsed > 0 ? "HINTS" : "NONE",
    complete,
    itemCount: answered.length,
    correctCount: answered.filter((item) => item.credit === 1).length,
    credit: round2(answered.reduce((total, item) => total + (item.credit ?? 0), 0)),
    hintsUsed,
    skills: { RECOGNITION: tally("RECOGNITION"), EXPLANATION: tally("EXPLANATION") },
    questionIds: answered.map((item) => item.id),
    sourceDocumentIds: [...new Set(answered.flatMap((item) => item.sources.map((source) => source.documentId)))],
  };
}

/**
 * Records an answer. Choices are graded by equality, open answers by rubric coverage.
 * The hint penalty is applied to the credit. Answering the last item completes the session.
 */
export function answerItem(store: ChapterMasteryStore, ctx: DomainContext, sessionId: string, itemId: string, answer: string): SessionResult {
  const found = findOpenItem(store, sessionId, itemId);
  if ("ok" in found) return found;
  const { session, item } = found;
  if (session.status !== "IN_PROGRESS") return fail("SESSION_ENDED", "Cette séance est terminée.");
  if (item.answer !== null) return fail("ALREADY_ANSWERED", "Une réponse validée ne peut pas être modifiée.");
  const factor = HINT_FACTORS[Math.min(item.hintsUsed, MAX_HINTS)];
  let graded: Pick<PracticeItem, "answer" | "correct" | "grading" | "credit">;
  if (item.kind === "OPEN") {
    const text = answer.trim();
    if (!text) return fail("EMPTY_ANSWER", "Écrivez votre explication avant de valider.");
    if (text.length > MAX_ANSWER_CHARS) return fail("ANSWER_TOO_LONG", `Explication limitée à ${MAX_ANSWER_CHARS} caractères.`);
    const grading = gradeOpenAnswer(item.rubric, text);
    const base = grading.verdict === "PASS" ? 1 : grading.verdict === "PARTIAL" ? 0.5 : 0;
    graded = { answer: text, correct: grading.verdict === "PASS", grading, credit: round2(base * factor) };
  } else {
    if (!item.choices.includes(answer)) return fail("INVALID_ANSWER", "Choisissez l'une des réponses proposées.");
    const correct = answer === item.expected;
    graded = { answer, correct, grading: null, credit: correct ? round2(factor) : 0 };
  }
  const now = ctx.now().toISOString();
  const items = session.items.map((candidate) => (candidate.id === itemId ? { ...candidate, ...graded, answeredAt: now } : candidate));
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

export type ContestResult = { ok: true; store: ChapterMasteryStore; contest: GradingContest } | { ok: false; error: { code: string; message: string } };

/**
 * Contests the automatic correction of an open answer (MASTER PROMPT §19). The contest is
 * recorded for review; it does not change the score, so a learner cannot raise it alone.
 */
export function contestGrading(store: ChapterMasteryStore, ctx: DomainContext, sessionId: string, itemId: string, reason: string): ContestResult {
  const found = findOpenItem(store, sessionId, itemId);
  if ("ok" in found) return found.ok ? { ok: false, error: { code: "UNKNOWN_ITEM", message: "Question introuvable." } } : found;
  const { session, item } = found;
  if (item.kind !== "OPEN" || item.grading === null) return { ok: false, error: { code: "NOT_CONTESTABLE", message: "Seule la correction d'une question ouverte répondue peut être contestée." } };
  if (store.contests.some((contest) => contest.sessionId === sessionId && contest.itemId === itemId)) {
    return { ok: false, error: { code: "ALREADY_CONTESTED", message: "Cette correction est déjà contestée." } };
  }
  const contest: GradingContest = { id: ctx.newId(), sessionId, itemId, chapterId: session.chapterId, createdAt: ctx.now().toISOString(), reason: reason.trim().slice(0, 500) };
  return { ok: true, contest, store: { ...store, revision: store.revision + 1, contests: [...store.contests, contest] } };
}

export function isContested(store: ChapterMasteryStore, sessionId: string, itemId: string): boolean {
  return store.contests.some((contest) => contest.sessionId === sessionId && contest.itemId === itemId);
}

export function chapterEvidence(store: ChapterMasteryStore, chapterId: string): ChapterEvidence[] {
  return store.evidence.filter((item) => item.chapterId === chapterId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function chapterContests(store: ChapterMasteryStore, chapterId: string): GradingContest[] {
  return store.contests.filter((contest) => contest.chapterId === chapterId);
}

// ---------------------------------------------------------------------------
// Mastery estimate — chapter-mastery-v2, documented in ADR-0006.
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

const CONFIDENCE_ORDER: readonly MasteryConfidence[] = ["NONE", "LOW", "MEDIUM", "HIGH"];

const scoreOf = (items: readonly ChapterEvidence[]) => {
  const answered = items.reduce((total, item) => total + item.itemCount, 0);
  return answered === 0 ? 0 : items.reduce((total, item) => total + item.credit, 0) / answered;
};

const percent = (value: number) => `${Math.round(value * 100)} %`;

function skillSummary(evidence: readonly ChapterEvidence[], skill: Skill) {
  const items = evidence.reduce((total, item) => total + item.skills[skill].items, 0);
  const credit = evidence.reduce((total, item) => total + item.skills[skill].credit, 0);
  return { items, score: items ? round2(credit / items) : null };
}

export function estimateMastery(evidence: readonly ChapterEvidence[], contests: readonly GradingContest[] = []): MasteryEstimate {
  const ordered = [...evidence].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const skills = { RECOGNITION: skillSummary(ordered, "RECOGNITION"), EXPLANATION: skillSummary(ordered, "EXPLANATION") };
  if (ordered.length === 0) {
    return {
      modelVersion: MASTERY_MODEL_VERSION,
      level: "NOT_EVALUATED",
      recentScore: null,
      answeredItems: 0,
      correctItems: 0,
      sessions: 0,
      distinctDays: 0,
      retained: false,
      explanationDemonstrated: false,
      skills,
      hintsUsed: 0,
      contests: contests.length,
      confidence: "NONE",
      reasons: ["Aucune séance réalisée sur ce chapitre."],
      ceiling: null,
      lastPracticedAt: null,
    };
  }
  const answeredItems = ordered.reduce((total, item) => total + item.itemCount, 0);
  const correctItems = ordered.reduce((total, item) => total + item.correctCount, 0);
  const hintsUsed = ordered.reduce((total, item) => total + item.hintsUsed, 0);
  const recent = ordered.slice(-RECENT_SESSIONS);
  const recentScore = round2(scoreOf(recent));
  const level: MasteryLevel = recentScore >= SUCCESS_THRESHOLD ? "PARTIAL_UNDERSTANDING" : recentScore >= ACQUIRING_THRESHOLD ? "ACQUIRING" : "DISCOVERY";
  const successes = ordered.filter((item) => item.itemCount > 0 && item.credit / item.itemCount >= SUCCESS_THRESHOLD);
  const firstSuccess = successes[0] ? Date.parse(successes[0].createdAt) : null;
  const retained = firstSuccess !== null && successes.some((item) => Date.parse(item.createdAt) - firstSuccess >= RETENTION_DAYS * 86_400_000);
  const explanationDemonstrated = ordered.some(
    (item) => item.skills.EXPLANATION.items >= 2 && item.skills.EXPLANATION.hintsUsed === 0 && item.skills.EXPLANATION.credit / item.skills.EXPLANATION.items >= SUCCESS_THRESHOLD,
  );
  const distinctDays = new Set(ordered.map((item) => item.createdAt.slice(0, 10))).size;
  let confidence: MasteryConfidence = answeredItems < 5 ? "LOW" : answeredItems < 15 || ordered.length < 2 ? "MEDIUM" : "HIGH";
  if (contests.length > 0) confidence = CONFIDENCE_ORDER[Math.max(1, CONFIDENCE_ORDER.indexOf(confidence) - 1)];

  const reasons = [
    `${correctItems}/${answeredItems} réponses entièrement réussies sur ${ordered.length} séance${ordered.length > 1 ? "s" : ""}.`,
    `${percent(recentScore)} du crédit sur ${recent.length === 1 ? "la dernière séance" : `les ${recent.length} dernières séances`} (seuils : ${percent(ACQUIRING_THRESHOLD)} et ${percent(SUCCESS_THRESHOLD)} ; une réponse partielle vaut la moitié, chaque indice réduit le crédit).`,
    retained
      ? `Réussite maintenue au moins ${RETENTION_DAYS} jours après une première réussite.`
      : `Rétention non démontrée : refaites une séance réussie au moins ${RETENTION_DAYS} jours après la première.`,
  ];
  if (skills.EXPLANATION.items > 0) {
    reasons.push(
      explanationDemonstrated
        ? "Explication démontrée : au moins deux notions expliquées avec vos mots, sans indice, avec 80 % des idées clés."
        : "Explication non encore démontrée sans indice (au moins deux questions ouvertes réussies à 80 % dans une même séance).",
    );
  }
  if (hintsUsed > 0) reasons.push(`${hintsUsed} indice${hintsUsed > 1 ? "s" : ""} utilisé${hintsUsed > 1 ? "s" : ""} : réponses comptées comme assistées.`);
  if (contests.length > 0) reasons.push(`${contests.length} correction${contests.length > 1 ? "s" : ""} contestée${contests.length > 1 ? "s" : ""} : à vérifier avec un corrigé ou un enseignant ; confiance réduite.`);
  if (ordered.some((item) => !item.complete)) reasons.push("Certaines séances ont été arrêtées : leurs réponses sont comptées.");
  if (confidence !== "HIGH") reasons.push("Peu de réponses ou corrections contestées : l'estimation reste incertaine.");

  const shown = skills.EXPLANATION.items > 0 ? "la reconnaissance (QCM) et l'explication (questions ouvertes)" : "la reconnaissance (QCM)";
  return {
    modelVersion: MASTERY_MODEL_VERSION,
    level,
    recentScore,
    answeredItems,
    correctItems,
    sessions: ordered.length,
    distinctDays,
    retained,
    explanationDemonstrated,
    skills,
    hintsUsed,
    contests: contests.length,
    confidence,
    reasons,
    ceiling: `Vos preuves montrent ${shown} des notions, pas leur application à un problème : l'estimation ne dépasse donc pas « Compréhension partielle ».`,
    lastPracticedAt: ordered[ordered.length - 1].createdAt,
  };
}
