import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  abandonSession,
  activeSession,
  answerItem,
  answerTokens,
  chapterContests,
  chapterEvidence,
  contestGrading,
  emptyStore,
  estimateMastery,
  gradeOpenAnswer,
  isContested,
  revealHint,
  startSession,
  type NewItem,
} from "../../../src/modules/chapter-mastery/core.ts";
import { CHAPTER_MASTERY_STORAGE_KEY, loadStore, saveStore } from "../../../src/modules/chapter-mastery/persistence.ts";
import type { ChapterEvidence, ChapterMasteryStore, GradingContest, SessionResult } from "../../../src/modules/chapter-mastery/types.ts";

function clock(start = "2026-11-29T10:00:00.000Z") {
  let next = 0;
  const now = Date.parse(start);
  return { ctx: { newId: () => `id-${++next}`, now: () => new Date(now) } };
}

function ok(result: SessionResult) {
  if (!result.ok) assert.fail(`${result.error.code}: ${result.error.message}`);
  return result;
}

const code = (result: { ok: boolean; error?: { code: string } }) => (result.ok ? "OK" : result.error?.code);

const choice: NewItem = {
  id: "q1",
  kind: "CHOICE",
  prompt: "Quelle notion… ?",
  choices: ["TCP", "UDP", "IP", "ARP"],
  expected: "TCP",
  hints: ["Ce n'est pas « UDP ».", "Ce n'est pas non plus « IP ».", "La réponse commence par « T… »."],
  sources: [{ documentId: "doc-a", pageNumber: 2, passageId: "p1", quote: "TCP est…" }],
};
const choice2: NewItem = { ...choice, id: "q2", choices: ["PDU", "Port", "Trame", "Bit"], expected: "PDU", hints: [], sources: [{ documentId: "doc-b", pageNumber: 1, passageId: "p3", quote: "Un PDU…" }] };
const open: NewItem = {
  id: "o1",
  kind: "OPEN",
  prompt: "Expliquez avec vos mots ce qu'est « encapsulation ».",
  choices: [],
  expected: "encapsulation : ajout d'un en-tête par chaque couche avant transmission.",
  rubric: [
    { key: "ajout", label: "ajout" },
    { key: "tete", label: "en-tête" },
    { key: "couche", label: "couche" },
    { key: "transmission", label: "transmission" },
  ],
  hints: ["Pensez à 4 idées clés.", "Idées : ajout, en-tête.", "Phrase masquée."],
  sources: [{ documentId: "doc-a", pageNumber: 1, passageId: "p0", quote: "L'encapsulation est l'ajout…" }],
};

const start = (store: ChapterMasteryStore, ctx: ReturnType<typeof clock>["ctx"], items: NewItem[] = [choice, choice2], chapterId = "ch-1") =>
  startSession(store, ctx, { subjectId: "subj-1", chapterId, generator: "test", items });

describe("chapter practice sessions", () => {
  it("commits expected answers at start and grades choices deterministically", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx));
    const sessionId = result.session.id;
    assert.deepEqual(result.session.items.map((item) => [item.kind, item.expected, item.answer, item.hintsUsed]), [["CHOICE", "TCP", null, 0], ["CHOICE", "PDU", null, 0]]);
    result = ok(answerItem(result.store, ctx, sessionId, "q1", "UDP"));
    assert.deepEqual([result.session.items[0].correct, result.session.items[0].credit], [false, 0]);
    assert.equal(result.evidence, null);
    result = ok(answerItem(result.store, ctx, sessionId, "q2", "PDU"));
    assert.equal(result.session.status, "COMPLETED");
    assert.ok(result.evidence);
    assert.deepEqual(
      [result.evidence.itemCount, result.evidence.correctCount, result.evidence.credit, result.evidence.assistance, result.evidence.complete],
      [2, 1, 1, "NONE", true],
    );
    assert.deepEqual(result.evidence.skills, { RECOGNITION: { items: 2, credit: 1, hintsUsed: 0 }, EXPLANATION: { items: 0, credit: 0, hintsUsed: 0 } });
    assert.deepEqual(result.evidence.sourceDocumentIds, ["doc-a", "doc-b"]);
  });

  it("never lets an answer be changed and refuses answers outside the choices", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx));
    const sessionId = result.session.id;
    assert.equal(code(answerItem(result.store, ctx, sessionId, "q1", "HTTP")), "INVALID_ANSWER");
    result = ok(answerItem(result.store, ctx, sessionId, "q1", "UDP"));
    assert.equal(code(answerItem(result.store, ctx, sessionId, "q1", "TCP")), "ALREADY_ANSWERED");
  });

  it("allows one active session per chapter and resumes it", () => {
    const { ctx } = clock();
    const result = ok(start(emptyStore(), ctx));
    assert.equal(code(start(result.store, ctx)), "ACTIVE_SESSION");
    assert.equal(activeSession(result.store, "subj-1", "ch-1")?.id, result.session.id);
    assert.equal(ok(start(result.store, ctx, [choice], "ch-2")).session.chapterId, "ch-2");
  });

  it("validates items", () => {
    const { ctx } = clock();
    assert.equal(start(emptyStore(), ctx, [{ ...choice, expected: "HTTP" }]).ok, false);
    assert.equal(start(emptyStore(), ctx, [{ ...choice, choices: ["TCP", "TCP"] }]).ok, false);
    assert.equal(start(emptyStore(), ctx, [choice, choice]).ok, false);
    assert.equal(start(emptyStore(), ctx, []).ok, false);
    assert.equal(start(emptyStore(), ctx, [{ ...choice, hints: ["a", "b", "c", "d"] }]).ok, false);
    assert.equal(start(emptyStore(), ctx, [{ ...open, choices: ["x", "y"] }]).ok, false);
    assert.equal(start(emptyStore(), ctx, [{ ...open, rubric: [{ key: "ajout", label: "ajout" }] }]).ok, false);
  });

  it("records the answers already given when a session is abandoned, none if nothing was answered", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx));
    result = ok(answerItem(result.store, ctx, result.session.id, "q1", "UDP"));
    result = ok(abandonSession(result.store, ctx, result.session.id));
    assert.equal(result.session.status, "ABANDONED");
    assert.deepEqual([result.evidence?.itemCount, result.evidence?.correctCount, result.evidence?.complete], [1, 0, false]);
    assert.equal(code(answerItem(result.store, ctx, result.session.id, "q2", "PDU")), "SESSION_ENDED");

    const started = ok(start(emptyStore(), ctx));
    const empty = ok(abandonSession(started.store, ctx, started.session.id));
    assert.equal(empty.evidence, null);
  });
});

describe("graded hints", () => {
  it("reveals hints one at a time before answering, and reduces the credit", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx, [choice]));
    const id = result.session.id;
    result = ok(revealHint(result.store, id, "q1"));
    result = ok(revealHint(result.store, id, "q1"));
    assert.equal(result.session.items[0].hintsUsed, 2);
    result = ok(answerItem(result.store, ctx, id, "q1", "TCP"));
    assert.deepEqual([result.session.items[0].correct, result.session.items[0].credit], [true, 0.5]);
    assert.ok(result.evidence);
    assert.deepEqual([result.evidence.correctCount, result.evidence.credit, result.evidence.assistance, result.evidence.hintsUsed], [0, 0.5, "HINTS", 2]);
    assert.equal(code(revealHint(result.store, id, "q1")), "SESSION_ENDED");
  });

  it("refuses hints after answering and beyond the available hints", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx, [choice2, choice]));
    const id = result.session.id;
    assert.equal(code(revealHint(result.store, id, "q2")), "NO_MORE_HINTS");
    result = ok(answerItem(result.store, ctx, id, "q2", "PDU"));
    assert.equal(code(revealHint(result.store, id, "q2")), "ALREADY_ANSWERED");
  });
});

describe("open answers graded by rubric", () => {
  it("normalises accents, case and plurals", () => {
    // Same rules as the Studio tokenizer: hyphens split words, short words keep their plural.
    assert.deepEqual([...answerTokens("Les En-Têtes des Couches")].sort(), ["couche", "des", "en", "les", "tete"]);
  });

  it("grades coverage into PASS, PARTIAL and FAIL with visible ideas", () => {
    const rubric = open.rubric ?? [];
    assert.deepEqual(gradeOpenAnswer(rubric, "Chaque couche fait l'ajout d'un en-tête avant la transmission."), {
      coverage: 1,
      covered: ["ajout", "en-tête", "couche", "transmission"],
      missing: [],
      verdict: "PASS",
    });
    assert.equal(gradeOpenAnswer(rubric, "On ajoute des couches, l'ajout se fait partout.").verdict, "PARTIAL");
    assert.equal(gradeOpenAnswer(rubric, "C'est quand on emballe les données.").verdict, "FAIL");
  });

  it("gives half credit to a partial answer, reduced further by hints", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx, [open]));
    const id = result.session.id;
    result = ok(revealHint(result.store, id, "o1"));
    result = ok(answerItem(result.store, ctx, id, "o1", "Chaque couche fait un ajout."));
    const item = result.session.items[0];
    assert.equal(item.grading?.verdict, "PARTIAL");
    assert.equal(item.credit, 0.38); // 0.5 × 0.75, rounded
    assert.deepEqual(result.evidence?.skills.EXPLANATION, { items: 1, credit: 0.38, hintsUsed: 1 });
  });

  it("refuses empty explanations", () => {
    const { ctx } = clock();
    const result = ok(start(emptyStore(), ctx, [open]));
    assert.equal(code(answerItem(result.store, ctx, result.session.id, "o1", "   ")), "EMPTY_ANSWER");
  });

  it("records contests separately without changing the score", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx, [open, choice]));
    const id = result.session.id;
    assert.equal(code(contestGrading(result.store, ctx, id, "o1", "pas encore")), "NOT_CONTESTABLE");
    result = ok(answerItem(result.store, ctx, id, "o1", "On emballe les données."));
    const contested = contestGrading(result.store, ctx, id, "o1", "J'ai dit la même chose avec d'autres mots.");
    assert.ok(contested.ok);
    if (!contested.ok) return;
    assert.equal(isContested(contested.store, id, "o1"), true);
    assert.equal(contested.store.sessions[0].items[0].credit, 0);
    assert.equal(code(contestGrading(contested.store, ctx, id, "o1", "encore")), "ALREADY_CONTESTED");
    assert.equal(code(contestGrading(contested.store, ctx, id, "q1", "x")), "NOT_CONTESTABLE");
    assert.equal(chapterContests(contested.store, "ch-1").length, 1);
  });
});

function evidence(createdAt: string, recognition: [number, number], explanation: [number, number, number] = [0, 0, 0], complete = true): ChapterEvidence {
  const [rItems, rCredit] = recognition;
  const [eItems, eCredit, eHints] = explanation;
  return {
    id: `e-${createdAt}`,
    sessionId: `s-${createdAt}`,
    subjectId: "subj-1",
    chapterId: "ch-1",
    createdAt,
    kind: "CHAPTER_PRACTICE",
    evaluationMethod: "DETERMINISTIC",
    assistance: eHints > 0 ? "HINTS" : "NONE",
    complete,
    itemCount: rItems + eItems,
    correctCount: Math.floor(rCredit + eCredit),
    credit: rCredit + eCredit,
    hintsUsed: eHints,
    skills: { RECOGNITION: { items: rItems, credit: rCredit, hintsUsed: 0 }, EXPLANATION: { items: eItems, credit: eCredit, hintsUsed: eHints } },
    questionIds: [],
    sourceDocumentIds: [],
  };
}

describe("chapter-mastery-v2 estimate", () => {
  it("stays NOT_EVALUATED without evidence, never 0 %", () => {
    const estimate = estimateMastery([]);
    assert.deepEqual([estimate.level, estimate.recentScore, estimate.confidence, estimate.modelVersion], ["NOT_EVALUATED", null, "NONE", "chapter-mastery-v2"]);
  });

  it("maps recent credit to levels and never exceeds partial understanding", () => {
    assert.equal(estimateMastery([evidence("2026-11-01T10:00:00.000Z", [5, 2])]).level, "DISCOVERY");
    assert.equal(estimateMastery([evidence("2026-11-01T10:00:00.000Z", [5, 3])]).level, "ACQUIRING");
    const perfect = Array.from({ length: 6 }, (_, i) => evidence(`2026-11-${String(i * 4 + 1).padStart(2, "0")}T10:00:00.000Z`, [5, 5], [2, 2, 0]));
    const estimate = estimateMastery(perfect);
    assert.equal(estimate.level, "PARTIAL_UNDERSTANDING");
    assert.ok(estimate.ceiling?.includes("l'explication"));
  });

  it("uses the last three sessions", () => {
    const history = ["01", "02", "03", "04", "05"].map((day, i) => evidence(`2026-11-${day}T10:00:00.000Z`, [5, i < 2 ? 5 : 1]));
    assert.deepEqual([estimateMastery(history).level, estimateMastery(history).recentScore], ["DISCOVERY", 0.2]);
  });

  it("detects retention and explanation demonstrated without hints", () => {
    const first = evidence("2026-11-01T10:00:00.000Z", [5, 5]);
    assert.equal(estimateMastery([first, evidence("2026-11-07T10:00:00.000Z", [5, 5])]).retained, false);
    assert.equal(estimateMastery([first, evidence("2026-11-08T10:00:00.000Z", [5, 4])]).retained, true);
    assert.equal(estimateMastery([evidence("2026-11-01T10:00:00.000Z", [3, 3], [2, 2, 0])]).explanationDemonstrated, true);
    assert.equal(estimateMastery([evidence("2026-11-01T10:00:00.000Z", [3, 3], [2, 1.5, 1])]).explanationDemonstrated, false);
    assert.equal(estimateMastery([evidence("2026-11-01T10:00:00.000Z", [3, 3], [1, 1, 0])]).explanationDemonstrated, false);
  });

  it("summarises skills, hints and contests, and lowers confidence on contests", () => {
    const history = [evidence("2026-11-01T10:00:00.000Z", [10, 9], [2, 1, 2]), evidence("2026-11-02T10:00:00.000Z", [10, 9])];
    const clean = estimateMastery(history);
    assert.deepEqual(clean.skills, { RECOGNITION: { items: 20, score: 0.9 }, EXPLANATION: { items: 2, score: 0.5 } });
    assert.equal(clean.confidence, "HIGH");
    const contest: GradingContest = { id: "c1", sessionId: "s", itemId: "o1", chapterId: "ch-1", createdAt: "2026-11-02T11:00:00.000Z", reason: "" };
    const contested = estimateMastery(history, [contest]);
    assert.equal(contested.confidence, "MEDIUM");
    assert.ok(contested.reasons.some((reason) => reason.includes("contestée")));
    assert.ok(contested.reasons.some((reason) => reason.includes("indices utilisés")));
  });

  it("filters evidence by chapter", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx));
    result = ok(answerItem(result.store, ctx, result.session.id, "q1", "TCP"));
    result = ok(abandonSession(result.store, ctx, result.session.id));
    assert.equal(chapterEvidence(result.store, "ch-2").length, 0);
    assert.ok(estimateMastery(chapterEvidence(result.store, "ch-1")).reasons.some((reason) => reason.includes("arrêtées")));
  });
});

describe("chapter mastery persistence", () => {
  const memory = (initial: Record<string, string> = {}) => {
    const data = new Map(Object.entries(initial));
    return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
  };

  it("saves, reloads and refuses stale revisions", () => {
    const storage = memory();
    const { ctx } = clock();
    const result = ok(start(emptyStore(), ctx, [choice, open]));
    assert.deepEqual(saveStore(storage, result.store, 0), { ok: true });
    assert.deepEqual(loadStore(storage), { status: "LOADED", store: result.store });
    assert.deepEqual(saveStore(storage, result.store, 0), { ok: false, reason: "CONFLICT" });
  });

  it("reports corrupted data and never overwrites it", () => {
    const storage = memory({ [CHAPTER_MASTERY_STORAGE_KEY]: "{oops" });
    assert.equal(loadStore(storage).status, "CORRUPTED");
    assert.equal(saveStore(storage, emptyStore(), 0).ok, false);
    assert.equal(storage.data.get(CHAPTER_MASTERY_STORAGE_KEY), "{oops");
  });

  it("rejects a stored item whose expected answer is not among its choices", () => {
    const { ctx } = clock();
    const tampered = JSON.parse(JSON.stringify(ok(start(emptyStore(), ctx)).store));
    tampered.sessions[0].items[0].expected = "HTTP";
    assert.equal(loadStore(memory({ [CHAPTER_MASTERY_STORAGE_KEY]: JSON.stringify(tampered) })).status, "CORRUPTED");
  });

  it("migrates v1 data (choice items, recognition evidence) without losing anything", () => {
    const v1 = {
      schemaVersion: 1,
      revision: 3,
      sessions: [
        {
          id: "s1", subjectId: "subj-1", chapterId: "ch-1", generator: "test", status: "COMPLETED", startedAt: "2026-11-29T10:00:00.000Z", endedAt: "2026-11-29T10:05:00.000Z",
          items: [{ id: "q1", prompt: "?", choices: ["TCP", "UDP"], expected: "TCP", sources: [], answer: "TCP", correct: true, answeredAt: "2026-11-29T10:01:00.000Z" }],
        },
      ],
      evidence: [
        {
          id: "e1", sessionId: "s1", subjectId: "subj-1", chapterId: "ch-1", createdAt: "2026-11-29T10:05:00.000Z", kind: "CHAPTER_QUIZ", skill: "RECOGNITION",
          evaluationMethod: "DETERMINISTIC_CHOICE", assistance: "NONE", complete: true, itemCount: 1, correctCount: 1, questionIds: ["q1"], sourceDocumentIds: [],
        },
      ],
    };
    const loaded = loadStore(memory({ [CHAPTER_MASTERY_STORAGE_KEY]: JSON.stringify(v1) }));
    assert.equal(loaded.status, "LOADED");
    assert.equal(loaded.store.revision, 3);
    assert.deepEqual([loaded.store.sessions[0].items[0].kind, loaded.store.sessions[0].items[0].credit], ["CHOICE", 1]);
    assert.deepEqual([loaded.store.evidence[0].credit, loaded.store.evidence[0].skills.RECOGNITION.items], [1, 1]);
    assert.deepEqual(loaded.store.contests, []);
    assert.equal(estimateMastery(loaded.store.evidence).level, "PARTIAL_UNDERSTANDING");
  });
});
