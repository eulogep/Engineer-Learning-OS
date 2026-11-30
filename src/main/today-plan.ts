/**
 * "Aujourd'hui" — the home screen's answer to three questions (product addendum §12):
 * what to resume, what to practise, what to review. Built only from the learner's own data
 * (academic workspace, practice sessions, Studio flashcards); when there is nothing yet, it
 * says how to start instead of showing placeholders. Deterministic: no AI needed to decide.
 */
import { chaptersOf, nextExam, prioritizeSubjects, daysBetween } from "../modules/academic-management/core.ts";
import type { AcademicWorkspace, Chapter, Subject } from "../modules/academic-management/types.ts";
import { chapterContests, chapterEvidence, estimateMastery } from "../modules/chapter-mastery/core.ts";
import type { ChapterMasteryStore, MasteryLevel } from "../modules/chapter-mastery/types.ts";

export type TodayAction = Readonly<{ title: string; detail: string; href: string; cta: string }>;

export type TodayPlan =
  | Readonly<{ kind: "START"; steps: readonly TodayAction[] }>
  | Readonly<{
      kind: "PLAN";
      resume: TodayAction | null;
      practice: TodayAction | null;
      review: TodayAction | null;
      setup: TodayAction | null;
      nextExam: Readonly<{ subject: string; label: string; inDays: number }> | null;
    }>;

const practiceHref = (subjectId: string, chapterId: string) => `/academic/practice?subject=${encodeURIComponent(subjectId)}&chapter=${encodeURIComponent(chapterId)}`;

const NEEDS_PRACTICE: readonly MasteryLevel[] = ["NOT_EVALUATED", "DISCOVERY", "ACQUIRING"];
const RETENTION_CHECK_DAYS = 7;

function hasDocuments(workspace: AcademicWorkspace, subject: Subject, chapter: Chapter): boolean {
  return workspace.documentLinks.some((link) => link.subjectId === subject.id && (link.chapterId === null || link.chapterId === chapter.id));
}

export function todayPlan(
  workspace: AcademicWorkspace | null,
  mastery: ChapterMasteryStore | null,
  studioCardsDue: number,
  today: string,
): TodayPlan {
  const subjects = workspace?.subjects.filter((subject) => subject.status === "ACTIVE") ?? [];
  if (!workspace || subjects.length === 0) {
    return {
      kind: "START",
      steps: [
        { title: "Ajoute une matière", detail: "Crée ton année, ton semestre et tes matières en quelques secondes.", href: "/academic", cta: "Ajouter mes cours" },
        { title: "Importe un cours", detail: "PDF, Markdown ou texte : tes documents restent sur cet ordinateur.", href: "/studio", cta: "Importer un cours" },
        { title: "Entraîne-toi", detail: "Des questions tirées de ton cours, avec la source de chaque réponse.", href: "/academic", cta: "Voir mes cours" },
      ],
    };
  }

  const titles = new Map(subjects.map((subject) => [subject.id, subject]));
  const ordered = prioritizeSubjects(workspace, today).map((priority) => titles.get(priority.subjectId)!).filter(Boolean);

  // 1. Resume an unfinished practice session.
  let resume: TodayAction | null = null;
  const running = mastery?.sessions.find((session) => session.status === "IN_PROGRESS" && titles.has(session.subjectId));
  if (running) {
    const subject = titles.get(running.subjectId)!;
    const chapter = chaptersOf(workspace, subject.id).find((candidate) => candidate.id === running.chapterId);
    if (chapter) {
      const answered = running.items.filter((item) => item.answer !== null).length;
      resume = {
        title: `Reprendre : ${chapter.title}`,
        detail: `${subject.title} · ${answered}/${running.items.length} questions faites`,
        href: practiceHref(subject.id, chapter.id),
        cta: "Reprendre la séance",
      };
    }
  }

  // 2. The chapter that most needs practice, in the order of the subjects' priority.
  let practice: TodayAction | null = null;
  let setup: TodayAction | null = null;
  for (const subject of ordered) {
    for (const chapter of chaptersOf(workspace, subject.id)) {
      const ready = chapter.notions.length > 0 && hasDocuments(workspace, subject, chapter);
      if (!ready) {
        setup ??= {
          title: `Prépare « ${chapter.title} »`,
          detail: chapter.notions.length === 0 ? "Ajoute les notions clés du chapitre pour pouvoir t'entraîner." : "Rattache un document de cours pour pouvoir t'entraîner.",
          href: "/academic",
          cta: "Compléter",
        };
        continue;
      }
      if (practice || (resume && running?.chapterId === chapter.id)) continue;
      const estimate = mastery ? estimateMastery(chapterEvidence(mastery, chapter.id), chapterContests(mastery, chapter.id)) : estimateMastery([]);
      const due =
        estimate.level === "PARTIAL_UNDERSTANDING" &&
        !estimate.retained &&
        estimate.lastPracticedAt !== null &&
        daysBetween(estimate.lastPracticedAt.slice(0, 10), today) >= RETENTION_CHECK_DAYS;
      if (NEEDS_PRACTICE.includes(estimate.level) || due) {
        practice = {
          title: `S'entraîner : ${chapter.title}`,
          detail:
            estimate.level === "NOT_EVALUATED"
              ? `${subject.title} · jamais testé`
              : due
                ? `${subject.title} · vérifie que tu t'en souviens, une semaine plus tard`
                : `${subject.title} · ${Math.round((estimate.recentScore ?? 0) * 100)} % de réussite récente`,
          href: practiceHref(subject.id, chapter.id),
          cta: "Commencer",
        };
      }
    }
  }

  // 3. Flashcards due in the Studio.
  const review: TodayAction | null =
    studioCardsDue > 0
      ? { title: `${studioCardsDue} carte${studioCardsDue > 1 ? "s" : ""} à réviser`, detail: "Réviser au bon moment aide à retenir plus longtemps.", href: "/studio", cta: "Réviser" }
      : null;

  const examSubject = ordered.find((subject) => nextExam(subject, today) !== null) ?? null;
  const exam = examSubject ? nextExam(examSubject, today) : null;

  return {
    kind: "PLAN",
    resume,
    practice,
    review,
    setup: practice ? null : setup,
    nextExam: examSubject && exam ? { subject: examSubject.title, label: exam.label, inDays: daysBetween(today, exam.on) } : null,
  };
}

/** Flashcards whose next review day is today or earlier. */
export function cardsDue(reviews: Readonly<Record<string, { nextReviewDay: string | null }>>, today: string): number {
  return Object.values(reviews).filter((review) => review.nextReviewDay !== null && review.nextReviewDay <= today).length;
}
