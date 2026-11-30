"use client";

import Link from "next/link";
import { ArrowRight, CalendarClock, PlayCircle, RotateCcw, Target, Wrench } from "lucide-react";
import { cardsDue, todayPlan, type TodayAction } from "@/main/today-plan";
import { knowledgeMap } from "@/main/knowledge-map";
import { StarGlyph } from "./KnowledgeMap";
import { useLearnerData } from "./useLearnerData";

/** "S'entraîner : Modèle OSI" → verb and highlighted subject, so the eye lands on WHAT to work on. */
function Title({ text }: { text: string }) {
  const split = text.indexOf(" : ");
  if (split === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, split + 3)}
      <span className="highlight">{text.slice(split + 3)}</span>
    </>
  );
}

function PrimaryAction({ action, icon: Icon }: { action: TodayAction; icon: typeof Target }) {
  return (
    <article className="ink-card flex flex-col gap-3 p-6 sm:p-7">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink">
        <Icon className="size-4" aria-hidden="true" />À faire maintenant
      </p>
      <h2 className="font-display text-2xl font-bold leading-tight text-slate-950 sm:text-3xl">
        <Title text={action.title} />
      </h2>
      <p className="text-base text-slate-700">{action.detail}</p>
      <Link
        href={action.href}
        className="mt-1 inline-flex min-h-12 w-fit items-center gap-2 rounded-md bg-ink px-5 text-sm font-semibold text-white hover:bg-ink-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
      >
        {action.cta}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </article>
  );
}

function SecondaryAction({ action, icon: Icon, note = false }: { action: TodayAction; icon: typeof Target; note?: boolean }) {
  return (
    <article className={note ? "flex flex-col gap-2 rounded-md border border-rule bg-[#fffdf4] p-5 shadow-sm md:rotate-1" : "flex flex-col gap-2 rounded-md border border-rule bg-white p-5"}>
      <p className="flex items-center gap-2 font-semibold text-slate-950">
        <Icon className="size-4 text-ink" aria-hidden="true" />
        {action.title}
      </p>
      <p className="text-sm text-slate-700">{action.detail}</p>
      <Link href={action.href} className="mt-auto inline-flex min-h-11 w-fit items-center gap-1 font-semibold text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink">
        {action.cta}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </article>
  );
}

/** Home: what to do now, from the learner's own courses (product addendum §12–13). */
export function TodayPlanCard() {
  const data = useLearnerData();
  if (data === null) return <p className="text-sm text-slate-600" role="status">Préparation de ta journée…</p>;
  const plan = todayPlan(data.workspace, data.mastery, cardsDue(data.studio.reviews, data.today), data.today);

  if (plan.kind === "START") {
    return (
      <section aria-labelledby="start-heading" className="space-y-4">
        <h2 id="start-heading" className="font-hand text-3xl text-clay">Commence en trois étapes</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {plan.steps.map((step, index) => (
            <li key={step.title} className={index === 0 ? "ink-card flex flex-col gap-2 p-5" : "flex flex-col gap-2 rounded-md border border-rule bg-white p-5"}>
              <p className="flex items-center gap-2 font-semibold text-slate-950">
                <span className="grid size-7 place-items-center rounded-full bg-ink font-display text-sm text-white" aria-hidden="true">{index + 1}</span>
                {step.title}
              </p>
              <p className="text-sm text-slate-700">{step.detail}</p>
              <Link
                href={step.href}
                className={
                  index === 0
                    ? "mt-auto inline-flex min-h-11 w-fit items-center gap-2 rounded-md bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
                    : "mt-auto inline-flex min-h-11 w-fit items-center gap-1 font-semibold text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                }
              >
                {step.cta}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    );
  }

  const primary = plan.resume ? { action: plan.resume, icon: PlayCircle } : plan.practice ? { action: plan.practice, icon: Target } : plan.setup ? { action: plan.setup, icon: Wrench } : null;
  const secondary = [
    plan.resume && plan.practice ? { action: plan.practice, icon: Target, note: false } : null,
    plan.review ? { action: plan.review, icon: RotateCcw, note: true } : null,
    primary?.action !== plan.setup && plan.setup ? { action: plan.setup, icon: Wrench, note: false } : null,
  ].filter((entry): entry is { action: TodayAction; icon: typeof Target; note: boolean } => entry !== null);
  const map = knowledgeMap(data.workspace, data.mastery, data.today);

  return (
    <div className="space-y-8">
      <section aria-label="À faire aujourd'hui" className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {primary ? (
          <PrimaryAction action={primary.action} icon={primary.icon} />
        ) : (
          <article className="flex flex-col gap-2 rounded-md border border-rule bg-white p-6">
            <p className="font-display text-2xl font-bold">Tout est à jour pour tes cours.</p>
            <p className="text-sm text-slate-700">Aucune révision due et aucun chapitre à retravailler pour l’instant.</p>
            <Link href="/academic" className="inline-flex min-h-11 w-fit items-center font-semibold text-ink underline underline-offset-4">Ajouter un chapitre</Link>
          </article>
        )}
        <div className="flex flex-col gap-4">
          {plan.nextExam ? (
            <p className="flex items-center gap-2 font-hand text-2xl text-clay">
              <CalendarClock className="size-5" aria-hidden="true" />
              {plan.nextExam.label} de {plan.nextExam.subject} {plan.nextExam.inDays === 0 ? "aujourd’hui" : `dans ${plan.nextExam.inDays} jour${plan.nextExam.inDays > 1 ? "s" : ""}`}
            </p>
          ) : null}
          {secondary.map((entry) => (
            <SecondaryAction key={entry.action.title} action={entry.action} icon={entry.icon} note={entry.note} />
          ))}
        </div>
      </section>

      {map.length ? (
        <section aria-labelledby="where-heading" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="where-heading" className="font-hand text-3xl text-slate-800">Où j’en suis</h2>
            <Link href="/progress" className="inline-flex min-h-11 items-center gap-1 font-semibold text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink">
              Voir ma carte du savoir <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {map.slice(0, 6).map((row) => (
              <li key={row.subjectId} className="border-t-[3px] border-ink pt-3">
                <p className="font-semibold text-slate-950">{row.title}</p>
                <p className="mt-1 text-sm text-slate-700">{row.summary}</p>
                {row.stars.length ? (
                  <div aria-hidden="true" className="mt-2 inline-flex flex-wrap gap-0.5 rounded-md bg-night px-2 py-1">
                    {row.stars.slice(0, 10).map((star) => (
                      <StarGlyph key={star.chapterId} state={star.state} size={20} />
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
