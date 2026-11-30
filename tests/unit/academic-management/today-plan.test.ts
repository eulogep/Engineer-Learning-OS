import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addChapter, addExamDate, createSemester, createSubject, createYear, emptyWorkspace, linkDocument, setChapterNotions } from "../../../src/modules/academic-management/core.ts";
import type { AcademicWorkspace, MutationResult } from "../../../src/modules/academic-management/types.ts";
import { answerItem, emptyStore, startSession, type NewItem } from "../../../src/modules/chapter-mastery/core.ts";
import type { ChapterEvidence, ChapterMasteryStore } from "../../../src/modules/chapter-mastery/types.ts";
import { cardsDue, todayPlan } from "../../../src/main/today-plan.ts";

function ok(result: MutationResult): AcademicWorkspace {
  if (!result.ok) assert.fail(JSON.stringify(result.errors));
  return result.workspace;
}

const TODAY = "2026-11-30";

/** Synthetic: two subjects; "Réseaux" has an exam in 5 days and two ready chapters. */
function fixture() {
  let next = 0;
  const ctx = { newId: () => `id-${++next}`, now: () => new Date("2026-11-30T09:00:00.000Z") };
  let ws = ok(createYear(emptyWorkspace(), ctx, { label: "Année", startsOn: "2026-09-01", endsOn: "2027-08-31" }));
  ws = ok(createSemester(ws, ctx, { yearId: ws.years[0].id, label: "S1", startsOn: "2026-09-01", endsOn: "2027-01-31" }));
  ws = ok(createSubject(ws, ctx, { semesterId: ws.semesters[0].id, title: "Anglais" }));
  ws = ok(createSubject(ws, ctx, { semesterId: ws.semesters[0].id, title: "Réseaux" }));
  const [english, network] = ws.subjects;
  ws = ok(addExamDate(ws, ctx, network.id, { label: "Partiel", on: "2026-12-05" }));
  ws = ok(addChapter(ws, ctx, network.id, { title: "OSI" }));
  ws = ok(addChapter(ws, ctx, network.id, { title: "Routage" }));
  ws = ok(addChapter(ws, ctx, english.id, { title: "Vocabulaire" }));
  const [osi, routing, vocabulary] = ws.chapters;
  ws = ok(setChapterNotions(ws, osi.id, ["encapsulation"]));
  ws = ok(setChapterNotions(ws, routing.id, ["routage"]));
  ws = ok(linkDocument(ws, ctx, { subjectId: network.id, documentId: "doc-1", documentTitle: "Cours" }));
  return { ctx, ws, network, english, osi, routing, vocabulary };
}

const evidence = (chapterId: string, createdAt: string, items: number, credit: number): ChapterEvidence => ({
  id: `e-${chapterId}-${createdAt}`,
  sessionId: `s-${createdAt}`,
  subjectId: "x",
  chapterId,
  createdAt,
  kind: "CHAPTER_PRACTICE",
  evaluationMethod: "DETERMINISTIC",
  assistance: "NONE",
  complete: true,
  itemCount: items,
  correctCount: Math.floor(credit),
  credit,
  hintsUsed: 0,
  skills: { RECOGNITION: { items, credit, hintsUsed: 0 }, EXPLANATION: { items: 0, credit: 0, hintsUsed: 0 } },
  questionIds: [],
  sourceDocumentIds: [],
});

const withEvidence = (...items: ChapterEvidence[]): ChapterMasteryStore => ({ ...emptyStore(), evidence: items });

describe("today plan", () => {
  it("explains how to start when there is no subject yet, without placeholders", () => {
    const plan = todayPlan(null, null, 0, TODAY);
    assert.equal(plan.kind, "START");
    assert.deepEqual(plan.kind === "START" && plan.steps.map((step) => step.href), ["/academic", "/studio", "/academic"]);
    assert.equal(todayPlan(emptyWorkspace(), null, 0, TODAY).kind, "START");
  });

  it("proposes the first ready chapter of the most urgent subject, never tested yet", () => {
    const { ws, osi, network } = fixture();
    const plan = todayPlan(ws, null, 0, TODAY);
    assert.equal(plan.kind, "PLAN");
    if (plan.kind !== "PLAN") return;
    assert.equal(plan.practice?.title, "S'entraîner : OSI");
    assert.match(plan.practice?.detail ?? "", /jamais testé/);
    assert.equal(plan.practice?.href, `/academic/practice?subject=${network.id}&chapter=${osi.id}`);
    assert.deepEqual(plan.nextExam, { subject: "Réseaux", label: "Partiel", inDays: 5 });
    assert.equal(plan.resume, null);
    assert.equal(plan.review, null);
  });

  it("skips chapters already understood and suggests the next one", () => {
    const { ws, osi } = fixture();
    const plan = todayPlan(ws, withEvidence(evidence(osi.id, "2026-11-29T10:00:00.000Z", 5, 5)), 0, TODAY);
    assert.equal(plan.kind === "PLAN" && plan.practice?.title, "S'entraîner : Routage");
  });

  it("brings an understood chapter back a week later to check retention", () => {
    const { ws, osi, routing } = fixture();
    const store = withEvidence(evidence(osi.id, "2026-11-20T10:00:00.000Z", 5, 5), evidence(routing.id, "2026-11-29T10:00:00.000Z", 5, 5));
    const plan = todayPlan(ws, store, 0, TODAY);
    assert.equal(plan.kind === "PLAN" && plan.practice?.title, "S'entraîner : OSI");
    assert.match((plan.kind === "PLAN" && plan.practice?.detail) || "", /une semaine plus tard/);
  });

  it("offers to resume an unfinished session first", () => {
    const { ws, ctx, network, osi } = fixture();
    const items: NewItem[] = [
      { id: "q1", prompt: "?", choices: ["a", "b"], expected: "a", sources: [] },
      { id: "q2", prompt: "?", choices: ["a", "b"], expected: "b", sources: [] },
    ];
    let result = startSession(emptyStore(), ctx, { subjectId: network.id, chapterId: osi.id, generator: "t", items });
    assert.ok(result.ok);
    if (!result.ok) return;
    result = answerItem(result.store, ctx, result.session.id, "q1", "a");
    assert.ok(result.ok);
    if (!result.ok) return;
    const plan = todayPlan(ws, result.store, 0, TODAY);
    assert.equal(plan.kind === "PLAN" && plan.resume?.title, "Reprendre : OSI");
    assert.match((plan.kind === "PLAN" && plan.resume?.detail) || "", /1\/2 questions faites/);
    assert.equal(plan.kind === "PLAN" && plan.practice?.title, "S'entraîner : Routage", "the resumed chapter is not proposed twice");
  });

  it("asks to complete a chapter when nothing is ready to practise", () => {
    const { ws, osi, routing } = fixture();
    const store = withEvidence(evidence(osi.id, "2026-11-29T10:00:00.000Z", 5, 5), evidence(routing.id, "2026-11-29T10:00:00.000Z", 5, 5));
    const plan = todayPlan(ws, store, 0, TODAY);
    assert.equal(plan.kind === "PLAN" && plan.practice, null);
    assert.equal(plan.kind === "PLAN" && plan.setup?.title, "Prépare « Vocabulaire »");
    assert.match((plan.kind === "PLAN" && plan.setup?.detail) || "", /notions clés/);
  });

  it("counts flashcards due today or earlier", () => {
    const reviews = { a: { nextReviewDay: "2026-11-29" }, b: { nextReviewDay: TODAY }, c: { nextReviewDay: "2026-12-01" }, d: { nextReviewDay: null } };
    assert.equal(cardsDue(reviews, TODAY), 2);
    const { ws } = fixture();
    const plan = todayPlan(ws, null, 2, TODAY);
    assert.equal(plan.kind === "PLAN" && plan.review?.title, "2 cartes à réviser");
  });
});
