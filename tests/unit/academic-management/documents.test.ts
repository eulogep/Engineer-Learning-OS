import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addChapter,
  createSemester,
  createSubject,
  createYear,
  documentLinksOf,
  emptyWorkspace,
  linkDocument,
  setDocumentLinkChapter,
  setSubjectStatus,
  unlinkDocument,
} from "../../../src/modules/academic-management/core.ts";
import { parseWorkspaceExport, loadWorkspace, ACADEMIC_WORKSPACE_STORAGE_KEY, serializeWorkspace } from "../../../src/modules/academic-management/persistence.ts";
import type { AcademicWorkspace, MutationResult } from "../../../src/modules/academic-management/types.ts";
import {
  linkableDocuments,
  normalizeLabel,
  resolveDocumentLinks,
  suggestDocuments,
  toDocumentRef,
  type StudioDocumentRef,
} from "../../../src/main/academic-documents.ts";
import type { StudioDocument } from "../../../src/modules/learning-studio/types.ts";

function ok(result: MutationResult): AcademicWorkspace {
  if (!result.ok) assert.fail(JSON.stringify(result.errors));
  return result.workspace;
}

function codes(result: MutationResult): string[] {
  assert.equal(result.ok, false);
  return result.ok ? [] : result.errors.map((error) => error.code);
}

/** Synthetic workspace: one subject with two chapters, a second subject. */
function fixture() {
  let next = 0;
  const ctx = { newId: () => `id-${++next}`, now: () => new Date("2026-11-29T10:00:00.000Z") };
  let ws = ok(createYear(emptyWorkspace(), ctx, { label: "Année test", startsOn: "2026-09-01", endsOn: "2027-08-31" }));
  ws = ok(createSemester(ws, ctx, { yearId: ws.years[0].id, label: "S1", startsOn: "2026-09-01", endsOn: "2027-01-31" }));
  ws = ok(createSubject(ws, ctx, { semesterId: ws.semesters[0].id, title: "Réseaux Informatiques", code: "NET-101" }));
  ws = ok(createSubject(ws, ctx, { semesterId: ws.semesters[0].id, title: "Bases de données" }));
  const [net, db] = ws.subjects;
  ws = ok(addChapter(ws, ctx, net.id, { title: "Modèle OSI" }));
  ws = ok(addChapter(ws, ctx, net.id, { title: "Routage" }));
  ws = ok(addChapter(ws, ctx, db.id, { title: "SQL" }));
  const [osi, routing, sql] = ws.chapters;
  return { ctx, ws, netId: net.id, dbId: db.id, osiId: osi.id, routingId: routing.id, sqlId: sql.id };
}

const ref = (id: string, title: string, subjectLabel: string): StudioDocumentRef => ({
  id,
  title,
  subjectLabel,
  chapterLabel: "",
  unit: "page",
  unitCount: 3,
  importedAt: "2026-11-01T00:00:00.000Z",
});

describe("academic management — document links", () => {
  it("links a document to a subject and to one of its chapters", () => {
    const { ctx, ws: base, netId, osiId } = fixture();
    let ws = ok(linkDocument(base, ctx, { subjectId: netId, documentId: "doc-a", documentTitle: "Cours complet" }));
    ws = ok(linkDocument(ws, ctx, { subjectId: netId, chapterId: osiId, documentId: "doc-b", documentTitle: "TD OSI" }));
    assert.deepEqual(
      documentLinksOf(ws, netId).map((link) => [link.documentId, link.chapterId]),
      [
        ["doc-a", null],
        ["doc-b", osiId],
      ],
    );
    assert.equal(ws.documentLinks[0].linkedAt, "2026-11-29T10:00:00.000Z");
  });

  it("refuses duplicates, foreign chapters, unknown subjects and empty ids", () => {
    const { ctx, ws: base, netId, sqlId } = fixture();
    const ws = ok(linkDocument(base, ctx, { subjectId: netId, documentId: "doc-a", documentTitle: "Cours" }));
    assert.deepEqual(codes(linkDocument(ws, ctx, { subjectId: netId, documentId: "doc-a", documentTitle: "Cours" })), ["DUPLICATE_LINK"]);
    assert.deepEqual(codes(linkDocument(ws, ctx, { subjectId: netId, chapterId: sqlId, documentId: "doc-z", documentTitle: "X" })), ["UNKNOWN_CHAPTER"]);
    assert.deepEqual(codes(linkDocument(ws, ctx, { subjectId: "ghost", documentId: "doc-z", documentTitle: "X" })), ["UNKNOWN_SUBJECT"]);
    assert.deepEqual(codes(linkDocument(ws, ctx, { subjectId: netId, documentId: "  ", documentTitle: "X" })), ["INVALID_DOCUMENT"]);
  });

  it("allows the same document in two different subjects", () => {
    const { ctx, ws: base, netId, dbId } = fixture();
    let ws = ok(linkDocument(base, ctx, { subjectId: netId, documentId: "doc-a", documentTitle: "Annexe" }));
    ws = ok(linkDocument(ws, ctx, { subjectId: dbId, documentId: "doc-a", documentTitle: "Annexe" }));
    assert.equal(ws.documentLinks.length, 2);
  });

  it("moves a link between chapters and back to the whole subject", () => {
    const { ctx, ws: base, netId, osiId, routingId, sqlId } = fixture();
    let ws = ok(linkDocument(base, ctx, { subjectId: netId, chapterId: osiId, documentId: "doc-a", documentTitle: "TD" }));
    const linkId = ws.documentLinks[0].id;
    ws = ok(setDocumentLinkChapter(ws, linkId, routingId));
    assert.equal(ws.documentLinks[0].chapterId, routingId);
    assert.deepEqual(codes(setDocumentLinkChapter(ws, linkId, sqlId)), ["UNKNOWN_CHAPTER"]);
    ws = ok(setDocumentLinkChapter(ws, linkId, null));
    assert.equal(ws.documentLinks[0].chapterId, null);
    assert.equal(ok(setDocumentLinkChapter(ws, linkId, null)).revision, ws.revision);
  });

  it("unlinks without affecting other links, and archiving keeps links", () => {
    const { ctx, ws: base, netId } = fixture();
    let ws = ok(linkDocument(base, ctx, { subjectId: netId, documentId: "doc-a", documentTitle: "A" }));
    ws = ok(linkDocument(ws, ctx, { subjectId: netId, documentId: "doc-b", documentTitle: "B" }));
    ws = ok(setSubjectStatus(ws, ctx, netId, "ARCHIVED"));
    assert.equal(ws.documentLinks.length, 2);
    ws = ok(unlinkDocument(ws, ws.documentLinks[0].id));
    assert.deepEqual(ws.documentLinks.map((link) => link.documentId), ["doc-b"]);
    assert.deepEqual(codes(unlinkDocument(ws, "ghost")), ["UNKNOWN_LINK"]);
  });
});

describe("academic management — schema v1 → v2 migration", () => {
  function v1Payload(): Record<string, unknown> {
    const { ws } = fixture();
    const { documentLinks: _omit, ...rest } = ws;
    return { ...rest, schemaVersion: 1 };
  }

  it("migrates a v1 export by adding an empty link list", () => {
    const text = JSON.stringify({ format: "elos.academic-workspace", exportedAt: "2026-11-01T00:00:00.000Z", workspace: v1Payload() });
    const parsed = parseWorkspaceExport(text);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.workspace.schemaVersion, 2);
    assert.deepEqual(parsed.workspace.documentLinks, []);
    assert.equal(parsed.workspace.subjects.length, 2);
  });

  it("migrates v1 data stored in the browser without losing records", () => {
    const store = new Map([[ACADEMIC_WORKSPACE_STORAGE_KEY, JSON.stringify(v1Payload())]]);
    const loaded = loadWorkspace({ getItem: (key) => store.get(key) ?? null, setItem: () => undefined });
    assert.equal(loaded.status, "LOADED");
    assert.equal(loaded.workspace.schemaVersion, 2);
    assert.equal(loaded.workspace.chapters.length, 3);
  });

  it("refuses links pointing at a chapter of another subject", () => {
    const { ctx, ws: base, netId, osiId, dbId } = fixture();
    const ws = ok(linkDocument(base, ctx, { subjectId: netId, chapterId: osiId, documentId: "doc-a", documentTitle: "TD" }));
    const payload = JSON.parse(serializeWorkspace(ws, new Date()));
    payload.workspace.documentLinks[0].subjectId = dbId;
    assert.deepEqual(parseWorkspaceExport(JSON.stringify(payload)), { ok: false, error: "Contenu incohérent : référence vers un élément absent." });
  });
});

describe("composition — academic workspace ↔ Learning Studio", () => {
  it("maps a Studio document to a minimal reference", () => {
    const document = {
      id: "doc-a",
      title: "Cours OSI",
      subjectId: "perso-reseaux",
      subjectLabel: "Réseaux",
      chapter: "OSI",
      docType: "COURSE",
      version: 1,
      synthetic: true,
      classification: "PERSONAL",
      unit: "section",
      pages: [{ pageNumber: 1, passages: [] }, { pageNumber: 2, passages: [] }],
    } as unknown as StudioDocument;
    assert.deepEqual(toDocumentRef(document), {
      id: "doc-a",
      title: "Cours OSI",
      subjectLabel: "Réseaux",
      chapterLabel: "OSI",
      unit: "section",
      unitCount: 2,
      importedAt: null,
    });
  });

  it("resolves links and flags documents missing from the library", () => {
    const { ctx, ws: base, netId, osiId } = fixture();
    let ws = ok(linkDocument(base, ctx, { subjectId: netId, chapterId: osiId, documentId: "doc-a", documentTitle: "TD OSI" }));
    ws = ok(linkDocument(ws, ctx, { subjectId: netId, documentId: "doc-gone", documentTitle: "Ancien cours" }));
    const resolved = resolveDocumentLinks(ws, netId, [ref("doc-a", "TD OSI v2", "Réseaux")]);
    assert.deepEqual(
      resolved.map((item) => [item.link.documentTitle, item.document?.title ?? null, item.chapter?.title ?? null]),
      [
        ["Ancien cours", null, null],
        ["TD OSI", "TD OSI v2", "Modèle OSI"],
      ],
    );
  });

  it("lists only documents not yet linked to the subject", () => {
    const { ctx, ws: base, netId } = fixture();
    const ws = ok(linkDocument(base, ctx, { subjectId: netId, documentId: "doc-a", documentTitle: "A" }));
    const library = [ref("doc-b", "Beta", ""), ref("doc-a", "Alpha", ""), ref("doc-c", "Gamma", "")];
    assert.deepEqual(linkableDocuments(ws, netId, library).map((document) => document.id), ["doc-b", "doc-c"]);
  });

  it("suggests exact label matches on title or code, ignoring accents and case", () => {
    const { ws, netId } = fixture();
    const subject = ws.subjects.find((candidate) => candidate.id === netId);
    assert.ok(subject);
    const library = [
      ref("doc-1", "Cours", "reseaux informatiques"),
      ref("doc-2", "TD", "NET 101"),
      ref("doc-3", "Hors sujet", "Réseaux"),
      ref("doc-4", "Autre", "Bases de données"),
    ];
    assert.deepEqual(suggestDocuments(ws, subject, library).map((document) => document.id), ["doc-1", "doc-2"]);
  });

  it("normalises labels", () => {
    assert.equal(normalizeLabel("  Réseaux & Télécoms "), "reseaux telecoms");
    assert.equal(normalizeLabel("NET-101"), "net 101");
  });
});
