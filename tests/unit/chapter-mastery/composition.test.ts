import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addChapter, createSemester, createSubject, createYear, emptyWorkspace, linkDocument, setChapterNotions } from "../../../src/modules/academic-management/core.ts";
import type { AcademicWorkspace, MutationResult } from "../../../src/modules/academic-management/types.ts";
import { answerItem, emptyStore, startSession } from "../../../src/modules/chapter-mastery/core.ts";
import { chapterNotions, practiceDocuments, preparePractice, PRACTICE_GENERATOR } from "../../../src/main/chapter-practice.ts";
import { SYNTHETIC_DOCUMENTS } from "../../../src/modules/learning-studio/fixtures.ts";

function ok(result: MutationResult): AcademicWorkspace {
  if (!result.ok) assert.fail(JSON.stringify(result.errors));
  return result.workspace;
}

/** Synthetic subject wired to the Studio's synthetic documents. */
function fixture() {
  let next = 0;
  const ctx = { newId: () => `id-${++next}`, now: () => new Date("2026-11-29T10:00:00.000Z") };
  let ws = ok(createYear(emptyWorkspace(), ctx, { label: "Année test", startsOn: "2026-09-01", endsOn: "2027-08-31" }));
  ws = ok(createSemester(ws, ctx, { yearId: ws.years[0].id, label: "S1", startsOn: "2026-09-01", endsOn: "2027-01-31" }));
  ws = ok(createSubject(ws, ctx, { semesterId: ws.semesters[0].id, title: "Réseaux" }));
  const subjectId = ws.subjects[0].id;
  ws = ok(addChapter(ws, ctx, subjectId, { title: "Modèle OSI" }));
  ws = ok(addChapter(ws, ctx, subjectId, { title: "Adressage" }));
  const [osi, addressing] = ws.chapters;
  ws = ok(setChapterNotions(ws, osi.id, ["encapsulation", "TCP", "UDP", "PDU"]));
  ws = ok(setChapterNotions(ws, addressing.id, ["adresse IPv4", "masque de sous-réseau"]));
  ws = ok(linkDocument(ws, ctx, { subjectId, chapterId: osi.id, documentId: "syn-reseaux-ch1-osi", documentTitle: "OSI" }));
  ws = ok(linkDocument(ws, ctx, { subjectId, documentId: "syn-reseaux-td2-ipv4", documentTitle: "TD IPv4" }));
  return { ctx, ws, subjectId, osiId: osi.id, addressingId: addressing.id };
}

describe("composition — chapter practice", () => {
  it("uses documents linked to the chapter plus whole-subject documents only", () => {
    const { ws, subjectId, osiId, addressingId } = fixture();
    assert.deepEqual(practiceDocuments(ws, subjectId, osiId, SYNTHETIC_DOCUMENTS).map((d) => d.id), ["syn-reseaux-ch1-osi", "syn-reseaux-td2-ipv4"]);
    assert.deepEqual(practiceDocuments(ws, subjectId, addressingId, SYNTHETIC_DOCUMENTS).map((d) => d.id), ["syn-reseaux-td2-ipv4"]);
  });

  it("feeds the chapter notions and the other chapters' notions to the generator", () => {
    const { ws, subjectId, osiId } = fixture();
    const notions = chapterNotions(ws, subjectId, osiId);
    assert.deepEqual(notions?.concepts.map((concept) => concept.label), ["encapsulation", "TCP", "UDP", "PDU"]);
    assert.deepEqual(notions?.related, ["adresse IPv4", "masque de sous-réseau"]);
    assert.equal(notions?.subject, "");
  });

  it("produces cited questions whose expected answer is a chapter notion", () => {
    const { ws, subjectId, osiId } = fixture();
    const prepared = preparePractice(ws, subjectId, osiId, SYNTHETIC_DOCUMENTS);
    assert.equal(prepared.status, "READY");
    if (prepared.status !== "READY") return;
    assert.ok(prepared.items.length >= 2, `only ${prepared.items.length} questions`);
    const linked = new Set(["syn-reseaux-ch1-osi", "syn-reseaux-td2-ipv4"]);
    for (const item of prepared.items) {
      assert.ok(item.choices.includes(item.expected));
      assert.ok(item.sources.length > 0, "every question cites its source");
      assert.ok(item.sources.every((source) => linked.has(source.documentId)), "sources come from linked documents only");
    }
  });

  it("plugs into a session end to end", () => {
    const { ws, subjectId, osiId, ctx } = fixture();
    const prepared = preparePractice(ws, subjectId, osiId, SYNTHETIC_DOCUMENTS);
    assert.equal(prepared.status, "READY");
    if (prepared.status !== "READY") return;
    let result = startSession(emptyStore(), ctx, { subjectId, chapterId: osiId, generator: PRACTICE_GENERATOR, items: prepared.items });
    for (const item of prepared.items) {
      assert.ok(result.ok);
      if (!result.ok) return;
      result = answerItem(result.store, ctx, result.session.id, item.id, item.expected);
    }
    assert.ok(result.ok && result.evidence);
    if (result.ok && result.evidence) assert.equal(result.evidence.correctCount, prepared.items.length);
  });

  it("reports why practice is not possible instead of inventing questions", () => {
    const { ws: base, subjectId, osiId, addressingId, ctx } = fixture();
    assert.equal(preparePractice(base, subjectId, "ghost", SYNTHETIC_DOCUMENTS).status, "UNKNOWN_CHAPTER");
    const noNotions = ok(setChapterNotions(base, osiId, []));
    assert.equal(preparePractice(noNotions, subjectId, osiId, SYNTHETIC_DOCUMENTS).status, "NO_NOTIONS");
    assert.equal(preparePractice(base, subjectId, osiId, []).status, "NO_DOCUMENTS");
    const unknownNotion = ok(setChapterNotions(base, addressingId, ["notion absente des supports"]));
    assert.equal(preparePractice(unknownNotion, subjectId, addressingId, SYNTHETIC_DOCUMENTS).status, "NO_QUESTIONS");
    void ctx;
  });
});
