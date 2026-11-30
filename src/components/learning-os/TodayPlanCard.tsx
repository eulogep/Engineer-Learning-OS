"use client";

import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, PlayCircle, RotateCcw, Target, Wrench } from "lucide-react";
import { ACADEMIC_WORKSPACE_STORAGE_KEY, loadWorkspace } from "@/modules/academic-management";
import { CHAPTER_MASTERY_STORAGE_KEY, loadStore } from "@/modules/chapter-mastery";
import { STUDIO_STATE_KEY, readStudioState } from "@/modules/learning-studio/core";
import { LEARNER_DOCUMENTS_CHANGED_EVENT } from "@/main/learner-documents";
import { cardsDue, todayPlan, type TodayAction } from "@/main/today-plan";

const KEYS = [ACADEMIC_WORKSPACE_STORAGE_KEY, CHAPTER_MASTERY_STORAGE_KEY, STUDIO_STATE_KEY];

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(LEARNER_DOCUMENTS_CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LEARNER_DOCUMENTS_CHANGED_EVENT, onChange);
  };
}

/** One string snapshot of the three stores (null on the server). */
function useSnapshot(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => KEYS.map((key) => storage()?.getItem(key) ?? "").join("\u0000"),
    () => null,
  );
}

function localDay(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function ActionTile({ action, icon: Icon, primary = false }: { action: TodayAction; icon: typeof Target; primary?: boolean }) {
  return (
    <li className={primary ? "rounded-2xl bg-emerald-950 p-5 text-white" : "rounded-2xl border border-slate-200 bg-white p-5"}>
      <p className={`flex items-center gap-2 text-sm font-semibold ${primary ? "text-white" : "text-slate-950"}`}>
        <Icon className={`size-5 shrink-0 ${primary ? "text-emerald-300" : "text-emerald-700"}`} aria-hidden="true" />
        {action.title}
      </p>
      <p className={`mt-1 text-sm ${primary ? "text-emerald-100" : "text-slate-600"}`}>{action.detail}</p>
      <Link
        href={action.href}
        className={`mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${
          primary ? "bg-white text-emerald-950 hover:bg-emerald-50" : "border border-slate-300 text-slate-800 hover:bg-slate-50"
        }`}
      >
        {action.cta}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** Home: what to do now, from the learner's own courses (product addendum §12–13). */
export function TodayPlanCard() {
  const snapshot = useSnapshot();
  const plan = useMemo(() => {
    if (snapshot === null) return null;
    const store = storage();
    const today = localDay();
    const workspace = loadWorkspace(store).workspace;
    const mastery = loadStore(store).store;
    const studio = readStudioState(store);
    return todayPlan(workspace, mastery, cardsDue(studio.reviews, today), today);
  }, [snapshot]);

  if (plan === null) return <p className="text-sm text-slate-500" role="status">Préparation de ta journée…</p>;

  if (plan.kind === "START") {
    return (
      <section aria-labelledby="start-heading" className="space-y-4 rounded-3xl border border-emerald-200 bg-emerald-50/50 p-5 sm:p-7">
        <h2 id="start-heading" className="text-lg font-semibold text-slate-950">Commence en trois étapes</h2>
        <ol className="grid gap-3 md:grid-cols-3">
          {plan.steps.map((step, index) => (
            <li key={step.title} className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-semibold text-slate-950">
                <span className="mr-2 inline-grid size-6 place-items-center rounded-full bg-emerald-950 text-xs text-white" aria-hidden="true">{index + 1}</span>
                {step.title}
              </p>
              <p className="mt-1 text-sm text-slate-600">{step.detail}</p>
              <Link
                href={step.href}
                className={`mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${
                  index === 0 ? "bg-emerald-950 text-white hover:bg-emerald-900" : "border border-slate-300 text-slate-800 hover:bg-slate-50"
                }`}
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

  const actions = [
    plan.resume ? { action: plan.resume, icon: PlayCircle } : null,
    plan.practice ? { action: plan.practice, icon: Target } : null,
    plan.review ? { action: plan.review, icon: RotateCcw } : null,
    plan.setup ? { action: plan.setup, icon: Wrench } : null,
  ].filter((entry): entry is { action: TodayAction; icon: typeof Target } => entry !== null);

  return (
    <section aria-labelledby="plan-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="plan-heading" className="text-lg font-semibold text-slate-950">Pour tes cours</h2>
        {plan.nextExam ? (
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <CalendarClock className="size-4 text-amber-700" aria-hidden="true" />
            {plan.nextExam.label} de {plan.nextExam.subject} {plan.nextExam.inDays === 0 ? "aujourd'hui" : `dans ${plan.nextExam.inDays} jour${plan.nextExam.inDays > 1 ? "s" : ""}`}
          </p>
        ) : null}
      </div>
      {actions.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {actions.map((entry, index) => (
            <ActionTile key={entry.action.title} action={entry.action} icon={entry.icon} primary={index === 0} />
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
          Tout est à jour pour tes cours : aucune révision due et aucun chapitre à retravailler.{" "}
          <Link href="/academic" className="font-medium text-emerald-800 underline underline-offset-2">Ajouter un chapitre</Link>
        </p>
      )}
    </section>
  );
}
