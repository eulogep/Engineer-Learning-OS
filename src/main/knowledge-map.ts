/**
 * "Ma carte du savoir" — each subject is a constellation, each chapter a star whose shape
 * and label (never colour alone) tell its estimated mastery. Built only from the learner's
 * academic workspace and practice evidence; deterministic.
 */
import { chaptersOf, daysBetween, nextExam, prioritizeSubjects } from "../modules/academic-management/core.ts";
import type { AcademicWorkspace } from "../modules/academic-management/types.ts";
import { chapterContests, chapterEvidence, estimateMastery, MASTERY_LABELS } from "../modules/chapter-mastery/core.ts";
import type { ChapterMasteryStore } from "../modules/chapter-mastery/types.ts";

/** Visual states of a star, from dimmest to brightest. */
export type StarState = "UNPREPARED" | "UNTESTED" | "DISCOVERY" | "ACQUIRING" | "UNDERSTOOD" | "RETAINED";

export const STAR_LABELS: Record<StarState, string> = {
  UNPREPARED: "À préparer",
  UNTESTED: "Pas encore testé",
  DISCOVERY: MASTERY_LABELS.DISCOVERY,
  ACQUIRING: MASTERY_LABELS.ACQUIRING,
  UNDERSTOOD: "Compris",
  RETAINED: "Compris et retenu",
};

export type MapStar = Readonly<{
  chapterId: string;
  title: string;
  state: StarState;
  label: string;
  /** Where the star leads: practice when the chapter is ready, the course page otherwise. */
  href: string;
  action: string;
}>;

export type MapConstellation = Readonly<{
  subjectId: string;
  title: string;
  exam: Readonly<{ label: string; inDays: number }> | null;
  stars: readonly MapStar[];
  summary: string;
}>;

export function knowledgeMap(workspace: AcademicWorkspace | null, mastery: ChapterMasteryStore | null, today: string): MapConstellation[] {
  if (!workspace) return [];
  const active = new Map(workspace.subjects.filter((subject) => subject.status === "ACTIVE").map((subject) => [subject.id, subject]));
  return prioritizeSubjects(workspace, today)
    .map((priority) => active.get(priority.subjectId))
    .filter((subject): subject is NonNullable<typeof subject> => Boolean(subject))
    .map((subject) => {
      const stars = chaptersOf(workspace, subject.id).map((chapter): MapStar => {
        const hasDocument = workspace.documentLinks.some((link) => link.subjectId === subject.id && (link.chapterId === null || link.chapterId === chapter.id));
        const ready = chapter.notions.length > 0 && hasDocument;
        const estimate = mastery ? estimateMastery(chapterEvidence(mastery, chapter.id), chapterContests(mastery, chapter.id)) : estimateMastery([]);
        const state: StarState = !ready
          ? "UNPREPARED"
          : estimate.level === "NOT_EVALUATED"
            ? "UNTESTED"
            : estimate.level === "DISCOVERY"
              ? "DISCOVERY"
              : estimate.level === "ACQUIRING"
                ? "ACQUIRING"
                : estimate.retained
                  ? "RETAINED"
                  : "UNDERSTOOD";
        return {
          chapterId: chapter.id,
          title: chapter.title,
          state,
          label: STAR_LABELS[state],
          href: ready ? `/academic/practice?subject=${encodeURIComponent(subject.id)}&chapter=${encodeURIComponent(chapter.id)}` : "/academic",
          action: ready ? (state === "UNTESTED" ? "Tester ce chapitre" : "S'entraîner") : "Préparer ce chapitre",
        };
      });
      const count = (states: StarState[]) => stars.filter((star) => states.includes(star.state)).length;
      const parts = [
        [count(["UNDERSTOOD", "RETAINED"]), "compris"],
        [count(["DISCOVERY", "ACQUIRING"]), "en cours"],
        [count(["UNTESTED"]), "à tester"],
        [count(["UNPREPARED"]), "à préparer"],
      ].filter(([n]) => (n as number) > 0).map(([n, word]) => `${n} ${word}`);
      const exam = nextExam(subject, today);
      return {
        subjectId: subject.id,
        title: subject.title,
        exam: exam ? { label: exam.label, inDays: daysBetween(today, exam.on) } : null,
        stars,
        summary: stars.length ? parts.join(" · ") : "Aucun chapitre pour l'instant",
      };
    });
}
