import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addChapter, addExamDate, createSemester, createSubject, createYear, emptyWorkspace, linkDocument, setChapterNotions, setSubjectStatus } from "../../../src/modules/academic-management/core.ts";
import type { AcademicWorkspace, MutationResult } from "../../../src/modules/academic-management/types.ts";
import { emptyStore } from "../../../src/modules/chapter-mastery/core.ts";
import type { ChapterEvidence } from "../../../src/modules/chapter-mastery/types.ts";
import { knowledgeMap } from "../../../src/main/knowledge-map.ts";

function ok(result: MutationResult): AcademicWorkspace {
  if (!result.ok) assert.fail(JSON.stringify(result.errors));
  return result.workspace;
}

const evidence = (chapterId: string, createdAt: string, credit: number): ChapterEvidence => ({
  id: `e-${chapterId}-${createdAt}`, sessionId: "s", subjectId: "x", chapterId, createdAt, kind: "CHAPTER_PRACTICE", evaluationMethod: "DETERMINISTIC",
  assistance: "NONE", complete: true, itemCount: 5, correctCount: Math.floor(credit), credit, hintsUsed: 0,
  skills: { RECOGNITION: { items: 5, credit, hintsUsed: 0 }, EXPLANATION: { items: 0, credit: 0, hintsUsed: 0 } }, questionIds: [], sourceDocumentIds: [],
});

/** Synthetic: "Réseaux" (exam in 7 days, 5 chapters at every state) and "Anglais" (no chapter). */
function fixture() {
  let next = 0;
  const ctx = { newId: () => `id-${++next}`, now: () => new Date("2026-11-30T09:00:00.000Z") };
  let ws = ok(createYear(emptyWorkspace(), ctx, { label: "Année", startsOn: "2026-09-01", endsOn: "2027-08-31" }));
  ws = ok(createSemester(ws, ctx, { yearId: ws.years[0].id, label: "S1", startsOn: "2026-09-01", endsOn: "2027-01-31" }));
  ws = ok(createSubject(ws, ctx, { semesterId: ws.semesters[0].id, title: "Anglais" }));
  ws = ok(createSubject(ws, ctx, { semesterId: ws.semesters[0].id, title: "Réseaux" }));
  const network = ws.subjects[1];
  ws = ok(addExamDate(ws, ctx, network.id, { label: "Partiel", on: "2026-12-07" }));
  for (const title of ["Adressage", "Routage", "OSI", "Sécurité", "Wi-Fi"]) ws = ok(addChapter(ws, ctx, network.id, { title }));
  const [addressing, routing, osi, security, wifi] = ws.chapters;
  for (const chapter of [addressing, routing, osi, wifi]) ws = ok(setChapterNotions(ws, chapter.id, ["notion"]));
  ws = ok(linkDocument(ws, ctx, { subjectId: network.id, documentId: "doc", documentTitle: "Cours" }));
  const store = {
    ...emptyStore(),
    evidence: [
      evidence(addressing.id, "2026-11-10T10:00:00.000Z", 5), evidence(addressing.id, "2026-11-20T10:00:00.000Z", 5),
      evidence(routing.id, "2026-11-28T10:00:00.000Z", 3),
      evidence(wifi.id, "2026-11-29T10:00:00.000Z", 4.5),
    ],
  };
  return { ws, store, network, ids: { addressing: addressing.id, routing: routing.id, osi: osi.id, security: security.id, wifi: wifi.id } };
}

describe("knowledge map", () => {
  it("is empty without a workspace", () => {
    assert.deepEqual(knowledgeMap(null, null, "2026-11-30"), []);
  });

  it("orders constellations by priority and gives every chapter a labelled state", () => {
    const { ws, store, network } = fixture();
    const map = knowledgeMap(ws, store, "2026-11-30");
    assert.deepEqual(map.map((row) => row.title), ["Réseaux", "Anglais"], "the subject with the closest exam comes first");
    const stars = map[0].stars;
    assert.deepEqual(stars.map((star) => [star.title, star.state, star.label]), [
      ["Adressage", "RETAINED", "Compris et retenu"],
      ["Routage", "ACQUIRING", "En acquisition"],
      ["OSI", "UNTESTED", "Pas encore testé"],
      ["Sécurité", "UNPREPARED", "À préparer"],
      ["Wi-Fi", "UNDERSTOOD", "Compris"],
    ]);
    assert.deepEqual(map[0].exam, { label: "Partiel", inDays: 7 });
    assert.equal(map[0].summary, "2 compris · 1 en cours · 1 à tester · 1 à préparer");
    assert.match(stars[2].href, new RegExp(`subject=${network.id}`));
    assert.equal(stars[2].action, "Tester ce chapitre");
    assert.deepEqual([stars[3].href, stars[3].action], ["/academic", "Préparer ce chapitre"]);
  });

  it("says when a subject has no chapter, and hides archived subjects", () => {
    const { ws, store } = fixture();
    assert.equal(knowledgeMap(ws, store, "2026-11-30")[1].summary, "Aucun chapitre pour l'instant");
    const archived = ok(setSubjectStatus(ws, { newId: () => "z", now: () => new Date() }, ws.subjects[0].id, "ARCHIVED"));
    assert.deepEqual(knowledgeMap(archived, store, "2026-11-30").map((row) => row.title), ["Réseaux"]);
  });
});
