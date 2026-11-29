import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  abandonSession,
  activeSession,
  answerItem,
  chapterEvidence,
  emptyStore,
  estimateMastery,
  startSession,
  type NewItem,
} from "../../../src/modules/chapter-mastery/core.ts";
import { CHAPTER_MASTERY_STORAGE_KEY, loadStore, saveStore } from "../../../src/modules/chapter-mastery/persistence.ts";
import type { ChapterEvidence, ChapterMasteryStore, SessionResult } from "../../../src/modules/chapter-mastery/types.ts";

function clock(start = "2026-11-29T10:00:00.000Z") {
  let next = 0;
  let now = Date.parse(start);
  return {
    ctx: { newId: () => `id-${++next}`, now: () => new Date(now) },
    advance: (ms: number) => {
      now += ms;
    },
  };
}

function ok(result: SessionResult) {
  if (!result.ok) assert.fail(`${result.error.code}: ${result.error.message}`);
  return result;
}

const items: NewItem[] = [
  { id: "q1", prompt: "Quelle notion… ?", choices: ["TCP", "UDP", "IP", "ARP"], expected: "TCP", sources: [{ documentId: "doc-a", pageNumber: 2, passageId: "p1", quote: "TCP est…" }] },
  { id: "q2", prompt: "Quelle notion… ?", choices: ["PDU", "Port", "Trame", "Bit"], expected: "PDU", sources: [{ documentId: "doc-b", pageNumber: 1, passageId: "p3", quote: "Un PDU…" }] },
];

const start = (store: ChapterMasteryStore, ctx: ReturnType<typeof clock>["ctx"], chapterId = "ch-1") =>
  startSession(store, ctx, { subjectId: "subj-1", chapterId, generator: "test", items });

describe("chapter practice sessions", () => {
  it("commits expected answers at start and grades answers deterministically", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx));
    const sessionId = result.session.id;
    assert.deepEqual(result.session.items.map((item) => [item.expected, item.answer]), [["TCP", null], ["PDU", null]]);
    result = ok(answerItem(result.store, ctx, sessionId, "q1", "UDP"));
    assert.equal(result.session.items[0].correct, false);
    assert.equal(result.session.status, "IN_PROGRESS");
    assert.equal(result.evidence, null);
    result = ok(answerItem(result.store, ctx, sessionId, "q2", "PDU"));
    assert.equal(result.session.status, "COMPLETED");
    assert.ok(result.evidence);
    assert.equal(result.evidence.itemCount, 2);
    assert.equal(result.evidence.correctCount, 1);
    assert.equal(result.evidence.complete, true);
    assert.equal(result.evidence.skill, "RECOGNITION");
    assert.deepEqual(result.evidence.sourceDocumentIds, ["doc-a", "doc-b"]);
    assert.equal(result.store.evidence.length, 1);
  });

  it("never lets an answer be changed, and refuses answers outside the choices", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx));
    const sessionId = result.session.id;
    assert.equal((answerItem(result.store, ctx, sessionId, "q1", "HTTP") as { error: { code: string } }).error.code, "INVALID_ANSWER");
    result = ok(answerItem(result.store, ctx, sessionId, "q1", "UDP"));
    const second = answerItem(result.store, ctx, sessionId, "q1", "TCP");
    assert.equal(second.ok, false);
    assert.equal(!second.ok && second.error.code, "ALREADY_ANSWERED");
  });

  it("allows one active session per chapter and resumes it", () => {
    const { ctx } = clock();
    const result = ok(start(emptyStore(), ctx));
    const again = start(result.store, ctx);
    assert.equal(!again.ok && again.error.code, "ACTIVE_SESSION");
    assert.equal(activeSession(result.store, "subj-1", "ch-1")?.id, result.session.id);
    assert.equal(ok(start(result.store, ctx, "ch-2")).session.chapterId, "ch-2");
  });

  it("validates items: expected among choices, distinct choices, unique ids", () => {
    const { ctx } = clock();
    const bad = (override: Partial<NewItem>) => startSession(emptyStore(), ctx, { subjectId: "s", chapterId: "c", generator: "t", items: [{ ...items[0], ...override }] });
    assert.equal(bad({ expected: "HTTP" }).ok, false);
    assert.equal(bad({ choices: ["TCP", "TCP"] }).ok, false);
    assert.equal(startSession(emptyStore(), ctx, { subjectId: "s", chapterId: "c", generator: "t", items: [items[0], items[0]] }).ok, false);
    assert.equal(startSession(emptyStore(), ctx, { subjectId: "s", chapterId: "c", generator: "t", items: [] }).ok, false);
  });

  it("records the answers already given when a session is abandoned", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx));
    result = ok(answerItem(result.store, ctx, result.session.id, "q1", "UDP"));
    result = ok(abandonSession(result.store, ctx, result.session.id));
    assert.equal(result.session.status, "ABANDONED");
    assert.deepEqual([result.evidence?.itemCount, result.evidence?.correctCount, result.evidence?.complete], [1, 0, false]);
    const late = answerItem(result.store, ctx, result.session.id, "q2", "PDU");
    assert.equal(!late.ok && late.error.code, "SESSION_ENDED");
  });

  it("records no evidence for a session abandoned before any answer", () => {
    const { ctx } = clock();
    const started = ok(start(emptyStore(), ctx));
    const result = ok(abandonSession(started.store, ctx, started.session.id));
    assert.equal(result.evidence, null);
    assert.equal(result.store.evidence.length, 0);
  });
});

function evidence(createdAt: string, itemCount: number, correctCount: number, complete = true): ChapterEvidence {
  return {
    id: `e-${createdAt}`,
    sessionId: `s-${createdAt}`,
    subjectId: "subj-1",
    chapterId: "ch-1",
    createdAt,
    kind: "CHAPTER_QUIZ",
    skill: "RECOGNITION",
    evaluationMethod: "DETERMINISTIC_CHOICE",
    assistance: "NONE",
    complete,
    itemCount,
    correctCount,
    questionIds: [],
    sourceDocumentIds: [],
  };
}

describe("chapter-mastery-v1 estimate", () => {
  it("stays NOT_EVALUATED without evidence, never 0 %", () => {
    const estimate = estimateMastery([]);
    assert.equal(estimate.level, "NOT_EVALUATED");
    assert.equal(estimate.recentAccuracy, null);
    assert.equal(estimate.confidence, "NONE");
    assert.equal(estimate.modelVersion, "chapter-mastery-v1");
  });

  it("maps recent accuracy to discovery, acquisition and partial understanding", () => {
    assert.equal(estimateMastery([evidence("2026-11-01T10:00:00.000Z", 5, 2)]).level, "DISCOVERY");
    assert.equal(estimateMastery([evidence("2026-11-01T10:00:00.000Z", 5, 3)]).level, "ACQUIRING");
    assert.equal(estimateMastery([evidence("2026-11-01T10:00:00.000Z", 5, 4)]).level, "PARTIAL_UNDERSTANDING");
  });

  it("never exceeds partial understanding with recognition-only evidence, even when perfect", () => {
    const perfect = Array.from({ length: 6 }, (_, i) => evidence(`2026-11-${String(i * 4 + 1).padStart(2, "0")}T10:00:00.000Z`, 5, 5));
    const estimate = estimateMastery(perfect);
    assert.equal(estimate.level, "PARTIAL_UNDERSTANDING");
    assert.equal(estimate.recentAccuracy, 1);
    assert.ok(estimate.ceiling?.includes("Compréhension partielle"));
  });

  it("uses the last three sessions so recent mistakes are visible", () => {
    const history = [
      evidence("2026-11-01T10:00:00.000Z", 5, 5),
      evidence("2026-11-02T10:00:00.000Z", 5, 5),
      evidence("2026-11-03T10:00:00.000Z", 5, 1),
      evidence("2026-11-04T10:00:00.000Z", 5, 1),
      evidence("2026-11-05T10:00:00.000Z", 5, 1),
    ];
    const estimate = estimateMastery(history);
    assert.equal(estimate.level, "DISCOVERY");
    assert.equal(estimate.recentAccuracy, 0.2);
    assert.equal(estimate.answeredItems, 25);
  });

  it("detects retention only after a success at least 7 days after the first success", () => {
    const first = evidence("2026-11-01T10:00:00.000Z", 5, 5);
    assert.equal(estimateMastery([first, evidence("2026-11-07T10:00:00.000Z", 5, 5)]).retained, false);
    assert.equal(estimateMastery([first, evidence("2026-11-08T10:00:00.000Z", 5, 4)]).retained, true);
    assert.equal(estimateMastery([first, evidence("2026-11-20T10:00:00.000Z", 5, 2)]).retained, false);
  });

  it("raises confidence with more answers and sessions", () => {
    assert.equal(estimateMastery([evidence("2026-11-01T10:00:00.000Z", 3, 3)]).confidence, "LOW");
    assert.equal(estimateMastery([evidence("2026-11-01T10:00:00.000Z", 10, 9)]).confidence, "MEDIUM");
    assert.equal(estimateMastery([evidence("2026-11-01T10:00:00.000Z", 10, 9), evidence("2026-11-02T10:00:00.000Z", 10, 9)]).confidence, "HIGH");
  });

  it("explains abandoned sessions and filters evidence by chapter", () => {
    const { ctx } = clock();
    let result = ok(start(emptyStore(), ctx));
    result = ok(answerItem(result.store, ctx, result.session.id, "q1", "TCP"));
    result = ok(abandonSession(result.store, ctx, result.session.id));
    assert.equal(chapterEvidence(result.store, "ch-2").length, 0);
    const estimate = estimateMastery(chapterEvidence(result.store, "ch-1"));
    assert.ok(estimate.reasons.some((reason) => reason.includes("abandonnées")));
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
    const result = ok(start(emptyStore(), ctx));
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
    const store = ok(start(emptyStore(), ctx)).store;
    const tampered = JSON.parse(JSON.stringify(store));
    tampered.sessions[0].items[0].expected = "HTTP";
    assert.equal(loadStore(memory({ [CHAPTER_MASTERY_STORAGE_KEY]: JSON.stringify(tampered) })).status, "CORRUPTED");
  });
});
