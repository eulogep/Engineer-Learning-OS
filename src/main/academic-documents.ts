/**
 * Composition: academic workspace ↔ Learning Studio library.
 *
 * Neither module imports the other. This file translates Studio documents into the minimal
 * reference the academic workspace needs, resolves stored links against the current library
 * and proposes (never applies) links whose Studio subject label matches the subject.
 */
import { chaptersOf, documentLinksOf } from "../modules/academic-management/core.ts";
import type { AcademicWorkspace, Chapter, DocumentLink, Subject } from "../modules/academic-management/types.ts";
import type { StudioDocument } from "../modules/learning-studio/types.ts";

export type StudioDocumentRef = Readonly<{
  id: string;
  title: string;
  subjectLabel: string;
  chapterLabel: string;
  unit: "page" | "section";
  unitCount: number;
  importedAt: string | null;
}>;

export function toDocumentRef(document: StudioDocument): StudioDocumentRef {
  return {
    id: document.id,
    title: document.title,
    subjectLabel: document.subjectLabel,
    chapterLabel: document.chapter,
    unit: document.unit ?? "page",
    unitCount: document.pages.length,
    importedAt: document.importedAt ?? null,
  };
}

export type ResolvedDocumentLink = Readonly<{
  link: DocumentLink;
  chapter: Chapter | null;
  /** null when the document is no longer in the Studio library (deleted or other browser). */
  document: StudioDocumentRef | null;
}>;

export function resolveDocumentLinks(workspace: AcademicWorkspace, subjectId: string, library: readonly StudioDocumentRef[]): ResolvedDocumentLink[] {
  const byId = new Map(library.map((document) => [document.id, document]));
  const chapters = new Map(chaptersOf(workspace, subjectId).map((chapter) => [chapter.id, chapter]));
  return documentLinksOf(workspace, subjectId).map((link) => ({
    link,
    chapter: link.chapterId === null ? null : chapters.get(link.chapterId) ?? null,
    document: byId.get(link.documentId) ?? null,
  }));
}

/** Library documents not yet linked to this subject, by title. */
export function linkableDocuments(workspace: AcademicWorkspace, subjectId: string, library: readonly StudioDocumentRef[]): StudioDocumentRef[] {
  const linked = new Set(workspace.documentLinks.filter((link) => link.subjectId === subjectId).map((link) => link.documentId));
  return library.filter((document) => !linked.has(document.id)).sort((a, b) => a.title.localeCompare(b.title, "fr"));
}

/** Lowercase, accents removed, punctuation collapsed: "Réseaux & Télécoms" → "reseaux telecoms". */
export function normalizeLabel(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("fr")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
}

/**
 * Suggestions only: documents whose Studio subject label equals the subject title or code
 * once normalised. A loose "contains" match would produce false positives ("SQL" ⊂ "NoSQL").
 */
export function suggestDocuments(workspace: AcademicWorkspace, subject: Subject, library: readonly StudioDocumentRef[]): StudioDocumentRef[] {
  const keys = new Set([subject.title, subject.code ?? ""].map(normalizeLabel).filter(Boolean));
  return linkableDocuments(workspace, subject.id, library).filter((document) => keys.has(normalizeLabel(document.subjectLabel)));
}
