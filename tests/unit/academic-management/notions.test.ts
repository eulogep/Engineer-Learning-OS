import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addChapter, createSemester, createSubject, createYear, emptyWorkspace, setChapterNotions } from "../../../src/modules/academic-management/core.ts";
import { ACADEMIC_WORKSPACE_STORAGE_KEY, loadWorkspace, parseWorkspaceExport } from "../../../src/modules/academic-management/persistence.ts";
import type { AcademicWorkspace, MutationResult } from "../../../src/modules/academic-management/types.ts";

function ok(result: MutationResult): AcademicWorkspace {
  if (!result.ok) assert.fail(JSON.stringify(result.errors));
  return result.workspace;
}

function fixture() {
  let next = 0;
  const ctx = { newId: () => `id-${++next}`, now: () => new Date("2026-11-29T10:00:00.000Z") };
  let ws = ok(createYear(emptyWorkspace(), ctx, { label: "Année test", startsOn: "2026-09-01", endsOn: "2027-08-31" }));
  ws = ok(createSemester(ws, ctx, { yearId: ws.years[0].id, label: "S1", startsOn: "2026-09-01", endsOn: "2027-01-31" }));
  ws = ok(createSubject(ws, ctx, { semesterId: ws.semesters[0].id, title: "Réseaux" }));
  ws = ok(addChapter(ws, ctx, ws.subjects[0].id, { title: "Commutation" }));
  return { ws, chapterId: ws.chapters[0].id };
}

describe("academic management — chapter notions", () => {
  it("starts empty and accepts a separated string, trimming and de-duplicating", () => {
    const { ws: base, chapterId } = fixture();
    assert.deepEqual(base.chapters[0].notions, []);
    const ws = ok(setChapterNotions(base, chapterId, " VLAN , commutateur;Trunk\nvlan ,  , adresse   MAC "));
    assert.deepEqual(ws.chapters[0].notions, ["VLAN", "commutateur", "Trunk", "adresse MAC"]);
  });

  it("does not bump the revision when nothing changes", () => {
    const { ws: base, chapterId } = fixture();
    const ws = ok(setChapterNotions(base, chapterId, ["VLAN"]));
    assert.equal(ok(setChapterNotions(ws, chapterId, "VLAN")).revision, ws.revision);
  });

  it("refuses unknown chapters, invalid input, overlong notions and too many notions", () => {
    const { ws, chapterId } = fixture();
    const code = (result: MutationResult) => (result.ok ? "OK" : result.errors[0].code);
    assert.equal(code(setChapterNotions(ws, "ghost", "VLAN")), "UNKNOWN_CHAPTER");
    assert.equal(code(setChapterNotions(ws, chapterId, 42)), "INVALID_NOTIONS");
    assert.equal(code(setChapterNotions(ws, chapterId, ["x".repeat(81)])), "NOTION_TOO_LONG");
    assert.equal(code(setChapterNotions(ws, chapterId, Array.from({ length: 31 }, (_, i) => `n${i}`))), "TOO_MANY_NOTIONS");
  });
});

describe("academic management — schema v2 → v3 migration", () => {
  function v2Payload() {
    const { ws } = fixture();
    return { ...ws, schemaVersion: 2, chapters: ws.chapters.map(({ notions: _omit, ...chapter }) => chapter) };
  }

  it("adds empty notions to every chapter of a v2 export", () => {
    const parsed = parseWorkspaceExport(JSON.stringify({ format: "elos.academic-workspace", exportedAt: "2026-11-01T00:00:00.000Z", workspace: v2Payload() }));
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.workspace.schemaVersion, 3);
    assert.deepEqual(parsed.workspace.chapters.map((chapter) => chapter.notions), [[]]);
  });

  it("migrates v2 browser data", () => {
    const store = new Map([[ACADEMIC_WORKSPACE_STORAGE_KEY, JSON.stringify(v2Payload())]]);
    const loaded = loadWorkspace({ getItem: (key) => store.get(key) ?? null, setItem: () => undefined });
    assert.equal(loaded.status, "LOADED");
    assert.deepEqual(loaded.workspace.chapters[0].notions, []);
  });

  it("refuses chapters whose notions are not strings", () => {
    const { ws } = fixture();
    const payload = { format: "elos.academic-workspace", exportedAt: "2026-11-01T00:00:00.000Z", workspace: { ...ws, chapters: [{ ...ws.chapters[0], notions: [1] }] } };
    assert.equal(parseWorkspaceExport(JSON.stringify(payload)).ok, false);
  });
});
