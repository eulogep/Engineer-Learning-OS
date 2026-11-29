/**
 * Composition: academic workspace + Learning Studio question generator → chapter practice.
 *
 * Questions come only from the documents the learner linked to the chapter (or to the whole
 * subject) and from the notions they entered. Nothing is invented: when the sources do not
 * support a question, no question is produced and the reason is reported.
 */
import { chaptersOf } from "../modules/academic-management/core.ts";
import type { AcademicWorkspace } from "../modules/academic-management/types.ts";
import type { NewItem } from "../modules/chapter-mastery/core.ts";
import { chapterSourceQuiz, type ChapterNotions } from "../modules/learning-studio/chapter-practice.ts";
import type { QuizQuestion, StudioDocument } from "../modules/learning-studio/types.ts";

export const PRACTICE_GENERATOR = "learning-studio/chapter-source-quiz" as const;
export const DEFAULT_QUESTION_COUNT = 5;

/** Documents linked to the chapter or to the whole subject that are present in the library. */
export function practiceDocuments(workspace: AcademicWorkspace, subjectId: string, chapterId: string, library: readonly StudioDocument[]): StudioDocument[] {
  const ids = new Set(
    workspace.documentLinks.filter((link) => link.subjectId === subjectId && (link.chapterId === null || link.chapterId === chapterId)).map((link) => link.documentId),
  );
  return library.filter((document) => ids.has(document.id));
}

/** Generator input. `subject` is left empty so the generator uses exactly the linked documents. */
export function chapterNotions(workspace: AcademicWorkspace, subjectId: string, chapterId: string): ChapterNotions | null {
  const chapters = chaptersOf(workspace, subjectId);
  const chapter = chapters.find((candidate) => candidate.id === chapterId);
  if (!chapter) return null;
  return {
    subject: "",
    title: chapter.title,
    concepts: chapter.notions.map((label) => ({ label })),
    related: chapters.filter((other) => other.id !== chapterId).flatMap((other) => other.notions),
    context: chapter.title,
  };
}

export function toPracticeItems(questions: readonly QuizQuestion[]): NewItem[] {
  return questions.map((question) => ({
    id: question.id,
    prompt: question.prompt,
    choices: [...question.choices],
    expected: question.answer,
    sources: question.citations.map((citation) => ({
      documentId: citation.documentId,
      pageNumber: citation.pageNumber,
      passageId: citation.passageId,
      quote: citation.quote,
    })),
  }));
}

export type PracticePreparation =
  | Readonly<{ status: "READY"; items: NewItem[]; documents: StudioDocument[] }>
  | Readonly<{ status: "UNKNOWN_CHAPTER" | "NO_NOTIONS" | "NO_DOCUMENTS" | "NO_QUESTIONS"; message: string }>;

export function preparePractice(
  workspace: AcademicWorkspace,
  subjectId: string,
  chapterId: string,
  library: readonly StudioDocument[],
  count = DEFAULT_QUESTION_COUNT,
): PracticePreparation {
  const notions = chapterNotions(workspace, subjectId, chapterId);
  if (!notions) return { status: "UNKNOWN_CHAPTER", message: "Chapitre introuvable dans votre cursus." };
  if (notions.concepts.length === 0) return { status: "NO_NOTIONS", message: "Ajoutez les notions clés du chapitre dans « Mon cursus » pour générer des questions." };
  const documents = practiceDocuments(workspace, subjectId, chapterId, library);
  if (documents.length === 0) {
    return { status: "NO_DOCUMENTS", message: "Rattachez au moins un document du Studio à ce chapitre ou à sa matière (et vérifiez qu'il est présent sur cet appareil)." };
  }
  const items = toPracticeItems(chapterSourceQuiz(documents, notions, count));
  if (items.length === 0) {
    return {
      status: "NO_QUESTIONS",
      message: "Vos documents ne contiennent pas de définition ni de phrase exploitable pour ces notions. Vérifiez l'orthographe des notions ou rattachez un autre support.",
    };
  }
  return { status: "READY", items, documents };
}
