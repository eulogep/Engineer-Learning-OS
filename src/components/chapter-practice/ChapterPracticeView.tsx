"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, XCircle } from "lucide-react";
import { preparePractice, PRACTICE_GENERATOR } from "@/main/chapter-practice";
import { chaptersOf, loadWorkspace } from "@/modules/academic-management";
import {
  CONFIDENCE_LABELS,
  MASTERY_LABELS,
  abandonSession,
  activeSession,
  answerItem,
  chapterEvidence,
  estimateMastery,
  loadStore,
  saveStore,
  startSession,
  type ChapterMasteryStore,
  type DomainContext,
  type PracticeSession,
  type SessionResult,
} from "@/modules/chapter-mastery";
import type { StudioDocument } from "@/modules/learning-studio/types";

const ctx: DomainContext = { newId: () => crypto.randomUUID(), now: () => new Date() };

const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-950 px-4 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50";
const ghostButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600";

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Client-only component (loaded with ssr: false): reading the URL at first render is safe. */
function requestedTarget() {
  const params = new URLSearchParams(window.location.search);
  return { subjectId: params.get("subject") ?? "", chapterId: params.get("chapter") ?? "" };
}

type Library = { status: "loading" } | { status: "ready"; documents: StudioDocument[] } | { status: "unavailable" };

function useLibrary(): Library {
  const [library, setLibrary] = useState<Library>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    import("@/modules/learning-studio/browser-library")
      .then((module) => module.listImportedDocuments())
      .then((documents) => {
        if (alive) setLibrary({ status: "ready", documents });
      })
      .catch(() => {
        if (alive) setLibrary({ status: "unavailable" });
      });
    return () => {
      alive = false;
    };
  }, []);
  return library;
}

export function ChapterPracticeView() {
  const [target] = useState(requestedTarget);
  const [workspace] = useState(() => loadWorkspace(storage()).workspace);
  const [loaded, setLoaded] = useState(() => loadStore(storage()));
  const library = useLibrary();
  const [choice, setChoice] = useState("");
  const [reviewItemId, setReviewItemId] = useState<string | null>(null);
  const [finishedSessionId, setFinishedSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const store = loaded.store;
  const subject = workspace.subjects.find((candidate) => candidate.id === target.subjectId) ?? null;
  const chapter = subject ? chaptersOf(workspace, subject.id).find((candidate) => candidate.id === target.chapterId) ?? null : null;
  const titles = useMemo(() => new Map((library.status === "ready" ? library.documents : []).map((document) => [document.id, document.title])), [library]);

  if (!subject || !chapter) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Entraînement</h1>
        <p className="text-sm text-slate-600">Chapitre introuvable dans votre cursus (sur cet appareil).</p>
        <Link href="/academic" className={ghostButtonClass}>Retour à mon cursus</Link>
      </div>
    );
  }
  const subjectId = subject.id;
  const chapterId = chapter.id;

  const running = activeSession(store, subjectId, chapterId);
  const finished = finishedSessionId ? store.sessions.find((session) => session.id === finishedSessionId) ?? null : null;
  const session: PracticeSession | null = running ?? finished;
  const estimate = estimateMastery(chapterEvidence(store, chapterId));

  function persist(result: SessionResult): SessionResult | null {
    if (!result.ok) {
      setError(result.error.message);
      return null;
    }
    const saved = saveStore(storage(), result.store, store.revision);
    if (!saved.ok) {
      setError(
        saved.reason === "CONFLICT"
          ? "Les données d'entraînement ont changé (autre onglet ?) ou sont illisibles. Rechargez la page avant de continuer."
          : "Enregistrement impossible : stockage du navigateur indisponible ou plein. Rien n'a été enregistré.",
      );
      setLoaded(loadStore(storage()));
      return null;
    }
    setError(null);
    setLoaded({ status: "LOADED", store: result.store });
    return result;
  }

  const preparation = library.status === "ready" && !session ? preparePractice(workspace, subjectId, chapterId, library.documents) : null;

  function start() {
    if (preparation?.status !== "READY") return;
    const result = persist(startSession(store, ctx, { subjectId, chapterId, generator: PRACTICE_GENERATOR, items: preparation.items }));
    if (result) {
      setFinishedSessionId(null);
      setReviewItemId(null);
      setChoice("");
    }
  }

  const current = session
    ? session.items.find((item) => item.id === reviewItemId) ?? (session.status === "IN_PROGRESS" ? session.items.find((item) => item.answer === null) ?? null : null)
    : null;
  const answeredCount = session ? session.items.filter((item) => item.answer !== null).length : 0;

  function submitAnswer() {
    if (!session || !current || !choice) return;
    const result = persist(answerItem(store, ctx, session.id, current.id, choice));
    if (!result || !result.ok) return;
    setReviewItemId(current.id);
    setChoice("");
    if (result.session.status !== "IN_PROGRESS") setFinishedSessionId(result.session.id);
  }

  function abandon() {
    if (!session || session.status !== "IN_PROGRESS") return;
    if (!window.confirm("Arrêter la séance ? Les réponses déjà données sont conservées comme preuves.")) return;
    const result = persist(abandonSession(store, ctx, session.id));
    if (result?.ok) {
      setFinishedSessionId(result.session.id);
      setReviewItemId(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-1">
        <p className="text-sm text-slate-500">
          <Link href="/academic" className="underline underline-offset-2">Mon cursus</Link> · {subject.title}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Entraînement — {chapter.title}</h1>
        <p className="text-sm text-slate-600">
          Questions tirées uniquement des documents rattachés à ce chapitre. La bonne réponse est fixée avant votre réponse et révélée ensuite, avec sa source.
        </p>
      </header>

      {loaded.status === "CORRUPTED" ? (
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          Les données d'entraînement enregistrées sont illisibles. Elles ne seront pas écrasées : aucune séance ne peut être enregistrée tant qu'elles sont présentes.
        </p>
      ) : null}
      {error ? <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">{error}</p> : null}

      {!session ? (
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-label="Préparation de la séance">
          {library.status === "loading" ? <p role="status" className="text-sm text-slate-600">Chargement de vos documents…</p> : null}
          {library.status === "unavailable" ? <p className="text-sm text-amber-800">La bibliothèque du Studio est inaccessible dans ce navigateur.</p> : null}
          {preparation && preparation.status !== "READY" ? (
            <>
              <p className="text-sm text-slate-700">{preparation.message}</p>
              <Link href="/academic" className={ghostButtonClass}>Compléter dans mon cursus</Link>
            </>
          ) : null}
          {preparation?.status === "READY" ? (
            <>
              <p className="text-sm text-slate-700">
                {preparation.items.length} question{preparation.items.length > 1 ? "s" : ""} à partir de {preparation.documents.length} document
                {preparation.documents.length > 1 ? "s" : ""} : {preparation.documents.map((document) => document.title).join(", ")}.
              </p>
              <button type="button" className={buttonClass} onClick={start} disabled={loaded.status === "CORRUPTED"}>Commencer la séance</button>
            </>
          ) : null}
        </section>
      ) : null}

      {session && current ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-label="Question">
          <p className="text-xs font-medium text-slate-500">
            Question {session.items.indexOf(current) + 1} sur {session.items.length} · {answeredCount} répondue{answeredCount > 1 ? "s" : ""}
          </p>
          {current.answer === null ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submitAnswer();
              }}
              className="space-y-3"
            >
              <fieldset className="space-y-2">
                <legend className="mb-2 text-base font-medium text-slate-950">{current.prompt}</legend>
                {current.choices.map((option) => (
                  <label key={option} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50">
                    <input type="radio" name="choice" value={option} checked={choice === option} onChange={() => setChoice(option)} className="size-4" />
                    {option}
                  </label>
                ))}
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={buttonClass} disabled={!choice}>Valider ma réponse</button>
                <button type="button" className={ghostButtonClass} onClick={abandon}>Arrêter la séance</button>
              </div>
            </form>
          ) : (
            <div className="space-y-3" role="status">
              <p className="text-base font-medium text-slate-950">{current.prompt}</p>
              <p className={current.correct ? "flex items-center gap-2 text-sm font-semibold text-emerald-800" : "flex items-center gap-2 text-sm font-semibold text-red-800"}>
                {current.correct ? <CheckCircle2 className="size-5" aria-hidden="true" /> : <XCircle className="size-5" aria-hidden="true" />}
                {current.correct ? "Bonne réponse" : `Réponse incorrecte : vous avez choisi « ${current.answer} »`}
              </p>
              <p className="text-sm text-slate-700">Réponse attendue : <span className="font-semibold">{current.expected}</span></p>
              {current.sources.map((source) => (
                <blockquote key={`${source.documentId}:${source.pageNumber}:${source.passageId}`} className="rounded-lg border-l-4 border-emerald-600 bg-slate-50 p-3 text-sm text-slate-700">
                  « {source.quote} »
                  <footer className="mt-1 text-xs text-slate-500">
                    {titles.get(source.documentId) ?? "Document"}, page {source.pageNumber} ·{" "}
                    <Link href={`/studio?doc=${encodeURIComponent(source.documentId)}`} className="inline-flex items-center gap-1 underline underline-offset-2">
                      Ouvrir la source <ExternalLink className="size-3" aria-hidden="true" />
                    </Link>
                  </footer>
                </blockquote>
              ))}
              <button type="button" className={buttonClass} onClick={() => setReviewItemId(null)}>
                {session.status === "IN_PROGRESS" ? "Question suivante" : "Voir le bilan"}
              </button>
            </div>
          )}
        </section>
      ) : null}

      {session && !current && session.status !== "IN_PROGRESS" ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-label="Bilan de la séance">
          <h2 className="text-base font-semibold text-slate-950">
            Bilan : {session.items.filter((item) => item.correct).length}/{answeredCount} bonne{answeredCount > 1 ? "s" : ""} réponse{answeredCount > 1 ? "s" : ""}
            {session.status === "ABANDONED" ? " (séance arrêtée)" : ""}
          </h2>
          <ul className="space-y-1 text-sm">
            {session.items.map((item, index) => (
              <li key={item.id} className="flex items-start gap-2">
                {item.answer === null ? <span className="text-slate-400">—</span> : item.correct ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-label="Correct" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-red-700" aria-label="Incorrect" />}
                <span>Q{index + 1} : {item.answer === null ? "non répondue" : item.correct ? item.expected : `${item.answer} → attendu : ${item.expected}`}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-label="Maîtrise estimée">
        <h2 className="text-base font-semibold text-slate-950">
          Maîtrise estimée : {MASTERY_LABELS[estimate.level]}
          {estimate.level === "NOT_EVALUATED" ? null : <span className="font-normal text-slate-600"> · confiance {CONFIDENCE_LABELS[estimate.confidence]}</span>}
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {estimate.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        {estimate.ceiling ? <p className="text-xs text-slate-500">{estimate.ceiling}</p> : null}
        <p className="text-xs text-slate-400">Modèle {estimate.modelVersion} : une estimation, pas une note.</p>
        {session && session.status !== "IN_PROGRESS" && !current ? (
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" className={buttonClass} onClick={() => setFinishedSessionId(null)}>Nouvelle séance</button>
            <Link href="/academic" className={ghostButtonClass}>Retour à mon cursus</Link>
          </div>
        ) : null}
      </section>
    </div>
  );
}
