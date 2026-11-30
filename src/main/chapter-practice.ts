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
import type { RubricTerm } from "../modules/chapter-mastery/types.ts";
import { chapterCards, chapterSourceQuiz, type ChapterNotions } from "../modules/learning-studio/chapter-practice.ts";
import { tokenize } from "../modules/learning-studio/core.ts";
import type { Flashcard, QuizQuestion, StudioDocument } from "../modules/learning-studio/types.ts";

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

const sourcesOf = (citations: QuizQuestion["citations"]) =>
  citations.map((citation) => ({ documentId: citation.documentId, pageNumber: citation.pageNumber, passageId: citation.passageId, quote: citation.quote }));

/** Graded hints for a multiple-choice item: eliminate one option, then another, then the first letter. */
export function choiceHints(question: QuizQuestion): string[] {
  const wrong = question.choices.filter((choice) => choice !== question.answer);
  const hints = wrong.slice(0, 2).map((choice, index) => (index === 0 ? `Ce n'est pas « ${choice} ».` : `Ce n'est pas non plus « ${choice} ».`));
  return [...hints, `La réponse commence par « ${question.answer.charAt(0).toUpperCase()}… ».`];
}

export function toPracticeItems(questions: readonly QuizQuestion[]): NewItem[] {
  return questions.map((question) => ({
    id: question.id,
    kind: "CHOICE" as const,
    prompt: question.prompt,
    choices: [...question.choices],
    expected: question.answer,
    hints: choiceHints(question),
    sources: sourcesOf(question.citations),
  }));
}

export const RUBRIC_SIZE = 4;

/** Generic words that are not key ideas of a definition (normalised, as produced by `tokenize`). */
const GENERIC_WORDS = new Set(
  "chaque ainsi autre autres avant apres aussi avoir etre lors toute tous toutes cette ceux celle celui peut peuvent doit doivent sont etait meme plusieurs certain certaine generalement souvent utilise utilisee permettant".split(" "),
);

/**
 * Key ideas of a definition: its most frequent content words (> 3 letters), excluding the
 * words of the notion itself, so repeating the notion's name earns nothing. Same tokenizer
 * as the Studio's Feynman feedback; `label` keeps the word as written in the source.
 */
export function rubricFor(term: string, definition: string, size = RUBRIC_SIZE): RubricTerm[] {
  const own = new Set(tokenize(term));
  const counts = new Map<string, number>();
  for (const token of tokenize(definition)) if (token.length > 3 && !own.has(token) && !GENERIC_WORDS.has(token)) counts.set(token, (counts.get(token) ?? 0) + 1);
  const words = definition.split(/[^\p{L}\p{N}'’-]+/u).filter(Boolean);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length || a[0].localeCompare(b[0]))
    .slice(0, size)
    .map(([key]) => ({ key, label: words.find((word) => tokenize(word)[0] === key) ?? key }));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Graded hints for an open item: initials, then half of the ideas, then the sentence with the ideas blanked. */
export function openHints(rubric: readonly RubricTerm[], card: Flashcard): string[] {
  const quote = card.citations[0]?.quote ?? `${card.term} : ${card.definition}.`;
  const blanked = rubric.reduce((text, term) => text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term.label)}(?![\\p{L}\\p{N}])`, "giu"), "_____"), quote);
  return [
    `Pensez à ${rubric.length} idées clés. Initiales : ${rubric.map((term) => `${term.label.charAt(0).toUpperCase()}…`).join(", ")}.`,
    `Idées à mobiliser (en partie) : ${rubric.slice(0, Math.ceil(rubric.length / 2)).map((term) => term.label).join(", ")}.`,
    `Phrase du cours, idées masquées : « ${blanked} »`,
  ];
}

/** Open "explain in your own words" items from the chapter's source definitions. */
export function toOpenItems(cards: readonly Flashcard[]): NewItem[] {
  return cards.flatMap((card) => {
    const rubric = rubricFor(card.term, card.definition);
    if (rubric.length < 2) return [];
    return [{
      id: `open:${card.id}`,
      kind: "OPEN" as const,
      prompt: `Expliquez avec vos mots ce qu'est « ${card.term} », comme à un camarade.`,
      choices: [],
      expected: `${card.term} : ${card.definition}.`,
      rubric,
      hints: openHints(rubric, card),
      sources: sourcesOf(card.citations),
    }];
  });
}

/** Open items only when enough notions remain for multiple-choice questions. */
export function openItemCount(conceptCount: number): number {
  return conceptCount >= 4 ? 2 : conceptCount >= 3 ? 1 : 0;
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
  // Open items first; their notions are then left out of the multiple-choice generation, because
  // a definition question quotes the definition and would give the open answer away.
  const open = toOpenItems(chapterCards(documents, notions)).slice(0, openItemCount(notions.concepts.length));
  const openTerms = new Set(open.map((item) => tokenize(item.expected.split(" : ")[0]).join(" ")));
  const choiceNotions: ChapterNotions = { ...notions, concepts: notions.concepts.filter((concept) => !openTerms.has(tokenize(concept.label).join(" "))) };
  const choices = toPracticeItems(chapterSourceQuiz(documents, choiceNotions, count)).filter(
    (item) => !openTerms.has(tokenize(item.expected).join(" ")),
  );
  const items = [...choices, ...open];
  if (items.length === 0) {
    return {
      status: "NO_QUESTIONS",
      message: "Vos documents ne contiennent pas de définition ni de phrase exploitable pour ces notions. Vérifiez l'orthographe des notions ou rattachez un autre support.",
    };
  }
  return { status: "READY", items, documents };
}
