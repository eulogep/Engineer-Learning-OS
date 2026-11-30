"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { CheckCircle2, CircleDashed, ExternalLink, Lightbulb, XCircle } from "lucide-react";
import { preparePractice, PRACTICE_GENERATOR } from "@/main/chapter-practice";
import { LEARNER_DOCUMENTS_CHANGED_EVENT } from "@/main/learner-documents";
import { LearnerStoreStatus, announceLocalWrite } from "@/components/learner-store/LearnerStoreSync";
import { chaptersOf, loadWorkspace } from "@/modules/academic-management";
import {
  CONFIDENCE_LABELS,
  MASTERY_LABELS,
  abandonSession,
  activeSession,
  answerItem,
  chapterContests,
  chapterEvidence,
  contestGrading,
  estimateMastery,
  isContested,
  loadStore,
  revealHint,
  saveStore,
  startSession,
  type ChapterMasteryStore,
  type DomainContext,
  type OpenVerdict,
  type PracticeItem,
  type PracticeSession,
} from "@/modules/chapter-mastery";

const VERDICT_LABELS: Record<OpenVerdict, string> = { PASS: "Réussi", PARTIAL: "Partiellement réussi", FAIL: "Pas encore acquis" };

function ItemOutcome({ item }: { item: PracticeItem }) {
  if (item.answer === null) return <CircleDashed className="mt-0.5 size-4 shrink-0 text-slate-400" aria-label="Non répondue" />;
  if (item.credit === 1) return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-label="Réussi" />;
  if ((item.credit ?? 0) > 0) return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-amber-600" aria-label="Réussi en partie" />;
  return <XCircle className="mt-0.5 size-4 shrink-0 text-red-700" aria-label="Incorrect" />;
}
import type { StudioDocument } from "@/modules/learning-studio/types";

const ctx: DomainContext = { newId: () => crypto.randomUUID(), now: () => new Date() };

const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 disabled:opacity-50";
const ghostButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-rule bg-white px-3 text-sm font-medium text-slate-700 hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink";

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
  // The sync bridge may restore a newer version from the database: reload the store then.
  useEffect(() => {
    const reload = () => setLoaded(loadStore(storage()));
    window.addEventListener(LEARNER_DOCUMENTS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(LEARNER_DOCUMENTS_CHANGED_EVENT, reload);
  }, []);
  const [choice, setChoice] = useState("");
  const [explanation, setExplanation] = useState("");
  const [contestReason, setContestReason] = useState("");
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
        <h1 className="font-display text-3xl font-bold text-slate-950">Entraînement</h1>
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
  const estimate = estimateMastery(chapterEvidence(store, chapterId), chapterContests(store, chapterId));

  function persist<R extends { ok: true; store: ChapterMasteryStore } | { ok: false; error: { message: string } }>(result: R): Extract<R, { ok: true }> | null {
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
    announceLocalWrite("chapter-mastery");
    return result as Extract<R, { ok: true }>;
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
    if (!session || !current) return;
    const answer = current.kind === "OPEN" ? explanation : choice;
    if (!answer.trim()) return;
    const result = persist(answerItem(store, ctx, session.id, current.id, answer));
    if (!result) return;
    setReviewItemId(current.id);
    setChoice("");
    setExplanation("");
    setContestReason("");
    if (result.session.status !== "IN_PROGRESS") setFinishedSessionId(result.session.id);
  }

  function hint() {
    if (session && current) persist(revealHint(store, session.id, current.id));
  }

  function contest() {
    if (session && current) persist(contestGrading(store, ctx, session.id, current.id, contestReason));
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
        <p className="text-sm text-slate-600">
          <Link href="/academic" className="underline underline-offset-2">Mon cursus</Link> · {subject.title}
        </p>
        <h1 className="font-display text-3xl font-bold leading-tight text-slate-950">
          <span className="block font-hand text-2xl font-normal text-clay">Entraînement</span>
          {chapter.title}
        </h1>
        <LearnerStoreStatus documentKey="chapter-mastery" />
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
        <section className="space-y-3 rounded-md border border-rule bg-white p-4 sm:p-6" aria-label="Préparation de la séance">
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
        <section className="space-y-4 rounded-md border border-rule bg-white p-4 sm:p-6" aria-label="Question">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600">
              Question {session.items.indexOf(current) + 1} sur {session.items.length} · {answeredCount} répondue{answeredCount > 1 ? "s" : ""}
            </p>
            <ol aria-hidden="true" className="flex gap-1.5">
              {session.items.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "size-2.5 rounded-full",
                    item === current ? "ring-2 ring-ink ring-offset-2" : "",
                    item.answer === null ? "border border-slate-500" : (item.credit ?? 0) > 0 ? "bg-ink" : "bg-clay",
                  )}
                />
              ))}
            </ol>
          </div>
          {current.answer === null ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submitAnswer();
              }}
              className="space-y-3"
            >
              {current.kind === "OPEN" ? (
                <label className="block space-y-2">
                  <span className="block text-base font-medium text-slate-950">{current.prompt}</span>
                  <span className="block text-xs text-slate-500">Corrigée par une grille d'idées clés tirées de la définition du cours. Répéter le nom de la notion ne rapporte rien.</span>
                  <textarea
                    name="explanation"
                    value={explanation}
                    onChange={(event) => setExplanation(event.target.value)}
                    rows={5}
                    maxLength={2000}
                    className="w-full rounded-md border border-rule p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  />
                </label>
              ) : (
                <fieldset className="space-y-2">
                  <legend className="mb-2 text-base font-medium text-slate-950">{current.prompt}</legend>
                  {current.choices.map((option) => (
                    <label key={option} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-rule px-3 py-2 text-sm hover:bg-paper has-[:checked]:border-ink has-[:checked]:bg-[#eef1fa] has-[:checked]:font-medium">
                      <input type="radio" name="choice" value={option} checked={choice === option} onChange={() => setChoice(option)} className="size-4" />
                      {option}
                    </label>
                  ))}
                </fieldset>
              )}
              {current.hintsUsed > 0 ? (
                <ol className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950" aria-label="Indices">
                  {current.hints.slice(0, current.hintsUsed).map((text, index) => (
                    <li key={text} className="flex gap-2"><Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden="true" />Indice {index + 1} : {text}</li>
                  ))}
                </ol>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={buttonClass} disabled={current.kind === "OPEN" ? !explanation.trim() : !choice}>Valider ma réponse</button>
                {current.hintsUsed < current.hints.length ? (
                  <button type="button" className={ghostButtonClass} onClick={hint}>
                    <Lightbulb className="size-4" aria-hidden="true" />Demander un indice ({current.hintsUsed + 1}/{current.hints.length})
                  </button>
                ) : null}
                <button type="button" className={ghostButtonClass} onClick={abandon}>Arrêter la séance</button>
              </div>
              {current.hints.length > 0 ? <p className="text-xs text-slate-500">Chaque indice réduit le crédit de la question (100 %, puis 75, 50 et 25 %).</p> : null}
            </form>
          ) : (
            <div className="space-y-3" role="status">
              <p className="text-base font-medium text-slate-950">{current.prompt}</p>
              {current.kind === "OPEN" && current.grading ? (
                <>
                  <p className={current.grading.verdict === "PASS" ? "flex items-center gap-2 text-sm font-semibold text-emerald-800" : current.grading.verdict === "PARTIAL" ? "flex items-center gap-2 text-sm font-semibold text-amber-800" : "flex items-center gap-2 text-sm font-semibold text-red-800"}>
                    {current.grading.verdict === "FAIL" ? <XCircle className="size-5" aria-hidden="true" /> : <CheckCircle2 className="size-5" aria-hidden="true" />}
                    {VERDICT_LABELS[current.grading.verdict]} : {Math.round(current.grading.coverage * 100)} % des idées clés
                  </p>
                  <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">Votre explication : « {current.answer} »</p>
                  <ul className="text-sm text-slate-700">
                    <li>Idées présentes : {current.grading.covered.length ? current.grading.covered.join(", ") : "aucune"}</li>
                    <li>Idées manquantes : {current.grading.missing.length ? current.grading.missing.join(", ") : "aucune"}</li>
                  </ul>
                  <p className="text-sm text-slate-700">Définition de référence : <span className="font-semibold">{current.expected}</span></p>
                </>
              ) : (
                <>
                  <p className={current.correct ? "flex items-center gap-2 text-sm font-semibold text-emerald-800" : "flex items-center gap-2 text-sm font-semibold text-red-800"}>
                    {current.correct ? <CheckCircle2 className="size-5" aria-hidden="true" /> : <XCircle className="size-5" aria-hidden="true" />}
                    {current.correct ? "Bonne réponse" : `Réponse incorrecte : vous avez choisi « ${current.answer} »`}
                  </p>
                  <p className="text-sm text-slate-700">Réponse attendue : <span className="font-semibold">{current.expected}</span></p>
                </>
              )}
              <p className="text-xs text-slate-500">
                Crédit obtenu : {Math.round((current.credit ?? 0) * 100)} %{current.hintsUsed ? ` (${current.hintsUsed} indice${current.hintsUsed > 1 ? "s" : ""} utilisé${current.hintsUsed > 1 ? "s" : ""})` : ""}.
              </p>
              {current.sources.map((source) => (
                <blockquote key={`${source.documentId}:${source.pageNumber}:${source.passageId}`} className="rounded-r-md border-l-4 border-ink bg-paper p-3 text-sm text-slate-700">
                  « {source.quote} »
                  <footer className="mt-1 text-xs text-slate-500">
                    {titles.get(source.documentId) ?? "Document"}, page {source.pageNumber} ·{" "}
                    <Link href={`/studio?doc=${encodeURIComponent(source.documentId)}`} className="inline-flex items-center gap-1 underline underline-offset-2">
                      Ouvrir la source <ExternalLink className="size-3" aria-hidden="true" />
                    </Link>
                  </footer>
                </blockquote>
              ))}
              {current.kind === "OPEN" && current.grading && current.grading.verdict !== "PASS" ? (
                isContested(store, session.id, current.id) ? (
                  <p className="text-sm text-slate-600">Correction contestée : elle sera signalée dans l'estimation. Vérifiez avec un corrigé ou un enseignant.</p>
                ) : (
                  <form
                    className="space-y-2 rounded-lg border border-slate-200 p-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      contest();
                    }}
                  >
                    <label className="block text-sm text-slate-700">
                      La correction automatique vous semble injuste ? Expliquez pourquoi (facultatif).
                      <textarea value={contestReason} onChange={(event) => setContestReason(event.target.value)} rows={2} maxLength={500} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" />
                    </label>
                    <button type="submit" className={ghostButtonClass}>Contester cette correction</button>
                    <p className="text-xs text-slate-500">La contestation est enregistrée pour vérification ; elle ne modifie pas le score.</p>
                  </form>
                )
              ) : null}
              <button type="button" className={buttonClass} onClick={() => setReviewItemId(null)}>
                {session.status === "IN_PROGRESS" ? "Question suivante" : "Voir le bilan"}
              </button>
            </div>
          )}
        </section>
      ) : null}

      {session && !current && session.status !== "IN_PROGRESS" ? (
        <section className="space-y-4 rounded-md border border-rule bg-white p-4 sm:p-6" aria-label="Bilan de la séance">
          <h2 className="text-base font-semibold text-slate-950">
            Bilan : {session.items.filter((item) => item.credit === 1).length}/{answeredCount} réponse{answeredCount > 1 ? "s" : ""} entièrement réussie{answeredCount > 1 ? "s" : ""}
            {" · "}crédit {Math.round(session.items.reduce((total, item) => total + (item.credit ?? 0), 0) * 100) / 100}/{answeredCount}
            {session.status === "ABANDONED" ? " (séance arrêtée)" : ""}
          </h2>
          <ul className="space-y-1 text-sm">
            {session.items.map((item, index) => (
              <li key={item.id} className="flex items-start gap-2">
                <ItemOutcome item={item} />
                <span>
                  Q{index + 1}
                  {item.kind === "OPEN" ? " (explication)" : ""} :{" "}
                  {item.answer === null
                    ? "non répondue"
                    : item.kind === "OPEN" && item.grading
                      ? `${VERDICT_LABELS[item.grading.verdict]} (${Math.round(item.grading.coverage * 100)} % des idées)`
                      : item.correct
                        ? item.expected
                        : `${item.answer} → attendu : ${item.expected}`}
                  {item.hintsUsed ? ` · ${item.hintsUsed} indice${item.hintsUsed > 1 ? "s" : ""}` : ""}
                  {isContested(store, session.id, item.id) ? " · contestée" : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-2 rounded-md border border-rule bg-white p-4 sm:p-6" aria-label="Maîtrise estimée">
        <h2 className="text-base font-semibold text-slate-950">
          Maîtrise estimée : {MASTERY_LABELS[estimate.level]}
          {estimate.level === "NOT_EVALUATED" ? null : <span className="font-normal text-slate-600"> · confiance {CONFIDENCE_LABELS[estimate.confidence]}</span>}
        </h2>
        {estimate.level !== "NOT_EVALUATED" ? (
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-2">
              <dt className="text-xs text-slate-500">Reconnaissance (QCM)</dt>
              <dd className="font-medium">{estimate.skills.RECOGNITION.score === null ? "—" : `${Math.round(estimate.skills.RECOGNITION.score * 100)} % sur ${estimate.skills.RECOGNITION.items}`}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <dt className="text-xs text-slate-500">Explication (questions ouvertes)</dt>
              <dd className="font-medium">{estimate.skills.EXPLANATION.score === null ? "—" : `${Math.round(estimate.skills.EXPLANATION.score * 100)} % sur ${estimate.skills.EXPLANATION.items}`}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <dt className="text-xs text-slate-500">Explication sans aide</dt>
              <dd className="font-medium">{estimate.explanationDemonstrated ? "Démontrée" : "Non démontrée"}</dd>
            </div>
          </dl>
        ) : null}
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {estimate.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        {estimate.ceiling ? <p className="text-xs text-slate-500">{estimate.ceiling}</p> : null}
        <p className="text-xs text-slate-500">Modèle {estimate.modelVersion} : une estimation, pas une note.</p>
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
