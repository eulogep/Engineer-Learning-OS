"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, Download, ExternalLink, FileText, Link2, Plus, Trash2, Unlink, Upload } from "lucide-react";
import { LEARNER_DOCUMENTS_CHANGED_EVENT } from "@/main/learner-documents";
import { LearnerStoreStatus, announceLocalWrite, forgetSyncState } from "@/components/learner-store/LearnerStoreSync";
import { linkableDocuments, resolveDocumentLinks, suggestDocuments, toDocumentRef, type StudioDocumentRef } from "@/main/academic-documents";
import {
  CHAPTER_MASTERY_STORAGE_KEY,
  CONFIDENCE_LABELS,
  MASTERY_LABELS,
  chapterContests,
  chapterEvidence,
  estimateMastery,
  loadStore,
  type ChapterMasteryStore,
} from "@/modules/chapter-mastery";
import {
  ACADEMIC_WORKSPACE_STORAGE_KEY,
  CHAPTER_PROGRESS,
  PRIORITY_MODEL_VERSION,
  addChapter,
  addExamDate,
  chapterSummary,
  chaptersOf,
  createSemester,
  createSubject,
  createYear,
  linkDocument,
  loadWorkspace,
  parseWorkspaceExport,
  prioritizeSubjects,
  quarantineCorruptedWorkspace,
  recordGrade,
  removeExamDate,
  removeGrade,
  saveWorkspace,
  searchSubjects,
  semesterAverage,
  serializeWorkspace,
  setChapterNotions,
  setChapterProgress,
  setDocumentLinkChapter,
  setGradingRules,
  setSubjectStatus,
  subjectAverage,
  unlinkDocument,
  updateSubject,
  type AcademicWorkspace,
  type AverageResult,
  type ChapterProgress,
  type DomainContext,
  type GradeKind,
  type GradeWeighting,
  type MutationResult,
  type SemesterAverageResult,
  type Subject,
  type ValidationError,
} from "@/modules/academic-management";

const LOCAL_CHANGE_EVENT = "elos:academic-workspace-changed";

const PROGRESS_LABELS: Record<ChapterProgress, string> = {
  NOT_STARTED: "Pas commencé",
  SEEN_IN_CLASS: "Vu en cours",
  STUDIED: "Étudié",
  REVIEWED: "Révisé",
};

const ctx: DomainContext = { newId: () => crypto.randomUUID(), now: () => new Date() };

function safeStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(LOCAL_CHANGE_EVENT, onChange);
  window.addEventListener(LEARNER_DOCUMENTS_CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LOCAL_CHANGE_EVENT, onChange);
    window.removeEventListener(LEARNER_DOCUMENTS_CHANGED_EVENT, onChange);
  };
}

/** Raw stored string; null during server rendering. */
function useStoredRaw(key: string = ACADEMIC_WORKSPACE_STORAGE_KEY): string | null {
  return useSyncExternalStore(
    subscribe,
    () => safeStorage()?.getItem(key) ?? "",
    () => null,
  );
}

/** Practice sessions and evidence (written by /academic/practice). Read-only here. */
function useMasteryStore(): ChapterMasteryStore | null {
  const raw = useStoredRaw(CHAPTER_MASTERY_STORAGE_KEY);
  return useMemo(() => (raw === null ? null : loadStore(safeStorage()).store), [raw]);
}

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function formText(form: HTMLFormElement, name: string): string {
  const value = new FormData(form).get(name);
  return typeof value === "string" ? value : "";
}

function averageLabel(result: AverageResult | SemesterAverageResult): string {
  return result.status === "COMPUTED" ? `${result.value} / ${result.scale}` : "Non calculable";
}

// ---------------------------------------------------------------------------
// Small presentational helpers
// ---------------------------------------------------------------------------

const inputClass =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600";
const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-950 px-4 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50";
const ghostButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600";

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="font-medium text-slate-700">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-labelledby={`section-${title}`}>
      <h2 id={`section-${title}`} className="text-base font-semibold text-slate-950">{title}</h2>
      {description ? <p className="mt-1 text-sm text-slate-600">{description}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

type StudioLibrary = Readonly<{ status: "loading" | "ready" | "unavailable"; documents: readonly StudioDocumentRef[] }>;

/**
 * Documents imported in the Learning Studio (IndexedDB, this browser only). The module is
 * loaded on demand so the IndexedDB/PDF code never runs during server rendering.
 */
function useStudioLibrary(): StudioLibrary {
  const [library, setLibrary] = useState<StudioLibrary>({ status: "loading", documents: [] });
  useEffect(() => {
    let alive = true;
    import("@/modules/learning-studio/browser-library")
      .then((module) => module.listImportedDocuments())
      .then((documents) => {
        if (alive) setLibrary({ status: "ready", documents: documents.map(toDocumentRef) });
      })
      .catch(() => {
        if (alive) setLibrary({ status: "unavailable", documents: [] });
      });
    return () => {
      alive = false;
    };
  }, []);
  return library;
}

export function AcademicWorkspaceView() {
  const raw = useStoredRaw();
  const loaded = useMemo(() => (raw === null ? null : loadWorkspace(safeStorage())), [raw]);
  const library = useStudioLibrary();
  const mastery = useMasteryStore();
  const [errors, setErrors] = useState<readonly ValidationError[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);

  if (loaded === null) {
    return <p className="text-sm text-slate-600" role="status">Chargement de votre cursus…</p>;
  }

  const workspace = loaded.workspace;
  const storageAvailable = safeStorage() !== null;
  const activeSemesters = workspace.semesters.filter((semester) => semester.status === "ACTIVE");
  const semesterId = selectedSemesterId && activeSemesters.some((s) => s.id === selectedSemesterId) ? selectedSemesterId : activeSemesters.at(-1)?.id ?? null;

  function apply(result: MutationResult, success?: string): boolean {
    if (!result.ok) {
      setErrors(result.errors);
      return false;
    }
    if (result.workspace === workspace) return true;
    if (loaded?.status === "CORRUPTED") {
      setErrors([{ field: "storage", code: "CORRUPTED", message: "Mettez d'abord de côté les données illisibles : aucune modification n'est enregistrée tant qu'elles sont présentes." }]);
      return false;
    }
    const saved = saveWorkspace(safeStorage(), result.workspace, workspace.revision);
    if (!saved.ok) {
      setErrors([
        {
          field: "storage",
          code: saved.reason,
          message:
            saved.reason === "CONFLICT"
              ? "Le cursus a été modifié dans un autre onglet. La vue a été actualisée : refaites votre modification."
              : saved.reason === "STORAGE_UNAVAILABLE"
                ? "Le stockage local du navigateur est indisponible : rien n'a été enregistré."
                : "L'enregistrement a échoué (espace de stockage plein ?). Rien n'a été modifié.",
        },
      ]);
      window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
      return false;
    }
    setErrors([]);
    setNotice(success ?? null);
    window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
    announceLocalWrite("academic-workspace");
    return true;
  }

  function onSubmit(handler: (form: HTMLFormElement) => MutationResult, success?: string) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (apply(handler(form), success)) form.reset();
    };
  }

  function exportFile() {
    const blob = new Blob([serializeWorkspace(workspace, new Date())], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `cursus-${todayKey()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importFile(file: File) {
    const parsed = parseWorkspaceExport(await file.text());
    if (!parsed.ok) {
      setErrors([{ field: "import", code: "IMPORT_REFUSED", message: parsed.error }]);
      return;
    }
    if (!window.confirm("Remplacer le cursus actuel par le fichier importé ? Exportez d'abord le cursus actuel si vous voulez le conserver.")) return;
    const replacement: AcademicWorkspace = { ...parsed.workspace, revision: workspace.revision + 1 };
    apply({ ok: true, workspace: replacement }, "Cursus importé.");
  }

  const today = todayKey();
  const priorities = semesterId ? prioritizeSubjects(workspace, today, { semesterId }) : [];
  const subjects = semesterId ? searchSubjects(workspace, { semesterId, query, includeArchived }) : [];

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Mon cursus</h1>
        <LearnerStoreStatus documentKey="academic-workspace" />
        <p className="max-w-3xl text-sm text-slate-600">
          Années, semestres, matières, chapitres, examens et notes. Données enregistrées uniquement sur cet appareil. Les moyennes ne
          sont calculées qu'à partir des règles que vous renseignez.
        </p>
      </header>

      {loaded.status === "CORRUPTED" ? (
        <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">Les données enregistrées sont illisibles.</p>
          <p className="mt-1">Rien n'a été écrasé. Vous pouvez les mettre de côté (copie conservée dans le navigateur) et repartir d'un cursus vide.</p>
          <button
            type="button"
            className={`${ghostButtonClass} mt-3`}
            onClick={() => {
              const storage = safeStorage();
              const result = storage ? quarantineCorruptedWorkspace(storage, new Date()) : { ok: false as const };
              setNotice(result.ok ? `Copie conservée sous la clé « ${result.backupKey} ».` : "La mise de côté a échoué : aucune donnée modifiée.");
              if (result.ok) forgetSyncState("academic-workspace");
              window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
            }}
          >
            Mettre de côté et repartir à zéro
          </button>
        </div>
      ) : null}

      {!storageAvailable ? (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          Le stockage local est indisponible (navigation privée ?). Aucune modification ne pourra être enregistrée.
        </p>
      ) : null}

      {errors.length ? (
        <ul role="alert" className="space-y-1 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {errors.map((error) => (
            <li key={`${error.field}-${error.code}`}>{error.message}</li>
          ))}
        </ul>
      ) : null}
      {notice ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {notice}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Structure" description="Créez une année universitaire, puis ses semestres.">
          <form className="grid gap-3 sm:grid-cols-3" onSubmit={onSubmit((form) => createYear(workspace, ctx, { label: formText(form, "label"), startsOn: formText(form, "startsOn"), endsOn: formText(form, "endsOn") }), "Année créée.")}>
            <Field label="Année"><input name="label" required className={inputClass} placeholder="2026–2027" /></Field>
            <Field label="Début"><input name="startsOn" type="date" required className={inputClass} /></Field>
            <Field label="Fin"><input name="endsOn" type="date" required className={inputClass} /></Field>
            <button type="submit" className={`${buttonClass} sm:col-span-3`}><Plus className="size-4" aria-hidden="true" />Ajouter l'année</button>
          </form>
          {workspace.years.length ? (
            <form
              className="mt-5 grid gap-3 border-t border-slate-200 pt-5 sm:grid-cols-2"
              onSubmit={onSubmit(
                (form) => createSemester(workspace, ctx, { yearId: formText(form, "yearId"), label: formText(form, "label"), startsOn: formText(form, "startsOn"), endsOn: formText(form, "endsOn") }),
                "Semestre créé.",
              )}
            >
              <Field label="Année">
                <select name="yearId" className={inputClass}>
                  {workspace.years.filter((year) => year.status === "ACTIVE").map((year) => (
                    <option key={year.id} value={year.id}>{year.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Semestre"><input name="label" required className={inputClass} placeholder="Semestre 1" /></Field>
              <Field label="Début"><input name="startsOn" type="date" required className={inputClass} /></Field>
              <Field label="Fin"><input name="endsOn" type="date" required className={inputClass} /></Field>
              <button type="submit" className={`${buttonClass} sm:col-span-2`}><Plus className="size-4" aria-hidden="true" />Ajouter le semestre</button>
            </form>
          ) : null}
        </Section>

        <GradingRulesSection workspace={workspace} apply={apply} />
      </div>

      {activeSemesters.length ? (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Semestre affiché">
              <select className={inputClass} value={semesterId ?? ""} onChange={(event) => setSelectedSemesterId(event.target.value)}>
                {activeSemesters.map((semester) => (
                  <option key={semester.id} value={semester.id}>
                    {workspace.years.find((year) => year.id === semester.yearId)?.label} · {semester.label}
                  </option>
                ))}
              </select>
            </Field>
            {semesterId ? <SemesterAverages workspace={workspace} semesterId={semesterId} /> : null}
          </div>

          <Section title="Priorités" description={`Classement explicable (${PRIORITY_MODEL_VERSION}) : examens proches, moyenne sous votre seuil, chapitres non révisés, coefficient.`}>
            {priorities.length === 0 ? (
              <p className="text-sm text-slate-600">Ajoutez des matières pour voir les priorités.</p>
            ) : (
              <ol className="space-y-2">
                {priorities.map((priority, index) => (
                  <li key={priority.subjectId} className="rounded-xl border border-slate-200 p-3">
                    <p className="text-sm font-semibold text-slate-950">
                      {index + 1}. {priority.title} <span className="font-normal text-slate-500">— {priority.score} pts</span>
                    </p>
                    {priority.reasons.length ? (
                      <ul className="mt-1 list-disc pl-5 text-sm text-slate-600">
                        {priority.reasons.map((reason) => (
                          <li key={reason.code}>{reason.detail} (+{reason.points})</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-sm text-slate-500">Aucun signal de priorité pour l'instant.</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Section>

          <Section title="Matières">
            {semesterId ? (
              <form
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
                onSubmit={onSubmit(
                  (form) =>
                    createSubject(workspace, ctx, {
                      semesterId,
                      title: formText(form, "title"),
                      code: formText(form, "code"),
                      domain: formText(form, "domain"),
                      teacher: formText(form, "teacher"),
                      coefficient: formText(form, "coefficient"),
                    }),
                  "Matière créée.",
                )}
              >
                <Field label="Nom"><input name="title" required className={inputClass} /></Field>
                <Field label="Code"><input name="code" className={inputClass} /></Field>
                <Field label="Domaine"><input name="domain" className={inputClass} placeholder="Réseaux, maths…" /></Field>
                <Field label="Enseignant"><input name="teacher" className={inputClass} /></Field>
                <Field label="Coefficient" hint="Laissez vide si inconnu."><input name="coefficient" type="number" min="0" step="0.5" className={inputClass} /></Field>
                <button type="submit" className={`${buttonClass} sm:col-span-2 lg:col-span-5`}><Plus className="size-4" aria-hidden="true" />Ajouter la matière</button>
              </form>
            ) : null}

            <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-slate-200 pt-5">
              <Field label="Rechercher"><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} className={inputClass} placeholder="Nom, code, domaine, enseignant" /></Field>
              <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={includeArchived} onChange={(event) => setIncludeArchived(event.target.checked)} className="size-4" />
                Afficher les matières archivées
              </label>
            </div>

            <div className="mt-4 space-y-3">
              {subjects.length === 0 ? <p className="text-sm text-slate-600">Aucune matière ne correspond.</p> : null}
              {subjects.map((subject) => (
                <SubjectCard key={subject.id} workspace={workspace} subject={subject} apply={apply} today={today} library={library} mastery={mastery} />
              ))}
            </div>
          </Section>
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
          Commencez par créer une année universitaire et un semestre.
        </p>
      )}

      <Section title="Export et import" description="Le fichier contient vos données personnelles : conservez-le en lieu sûr.">
        <div className="flex flex-wrap gap-3">
          <button type="button" className={ghostButtonClass} onClick={exportFile}><Download className="size-4" aria-hidden="true" />Exporter (JSON)</button>
          <label className={`${ghostButtonClass} cursor-pointer`}>
            <Upload className="size-4" aria-hidden="true" />Importer un export
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void importFile(file);
              }}
            />
          </label>
        </div>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-sections
// ---------------------------------------------------------------------------

type Apply = (result: MutationResult, success?: string) => boolean;

function GradingRulesSection({ workspace, apply }: { workspace: AcademicWorkspace; apply: Apply }) {
  const { rules } = workspace;
  return (
    <Section title="Règles de notation" description="Renseignez les règles de votre établissement. Sans elles, aucune moyenne n'est calculée.">
      <form
        key={workspace.revision}
        className="grid gap-3 sm:grid-cols-3"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const scale = formText(form, "scale");
          const threshold = formText(form, "passThreshold");
          const weighting = formText(form, "gradeWeighting");
          apply(
            setGradingRules(workspace, {
              scale: scale === "" ? null : Number(scale),
              passThreshold: threshold === "" ? null : Number(threshold),
              gradeWeighting: weighting === "" ? null : (weighting as GradeWeighting),
            }),
            "Règles enregistrées.",
          );
        }}
      >
        <Field label="Barème"><input name="scale" type="number" min="1" step="any" defaultValue={rules.scale ?? ""} className={inputClass} placeholder="20" /></Field>
        <Field label="Seuil de validation"><input name="passThreshold" type="number" min="0" step="any" defaultValue={rules.passThreshold ?? ""} className={inputClass} placeholder="10" /></Field>
        <Field label="Pondération des notes">
          <select name="gradeWeighting" defaultValue={rules.gradeWeighting ?? ""} className={inputClass}>
            <option value="">Non renseignée</option>
            <option value="EXPLICIT_WEIGHTS">Poids saisis par note</option>
            <option value="EQUAL_WEIGHTS">Toutes les notes ont le même poids</option>
          </select>
        </Field>
        <button type="submit" className={`${buttonClass} sm:col-span-3`}>Enregistrer les règles</button>
      </form>
    </Section>
  );
}

function SemesterAverages({ workspace, semesterId }: { workspace: AcademicWorkspace; semesterId: string }) {
  const official = semesterAverage(workspace, semesterId, ["OFFICIAL"]);
  const estimated = semesterAverage(workspace, semesterId, ["OFFICIAL", "ESTIMATED"]);
  return (
    <dl className="flex flex-wrap gap-3 text-sm">
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-2">
        <dt className="text-xs text-slate-500">Moyenne officielle</dt>
        <dd className="font-semibold" title={official.status === "NOT_COMPUTABLE" ? official.detail : undefined}>{averageLabel(official)}</dd>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-2">
        <dt className="text-xs text-slate-500">Avec notes estimées</dt>
        <dd className="font-semibold" title={estimated.status === "NOT_COMPUTABLE" ? estimated.detail : undefined}>{averageLabel(estimated)}</dd>
      </div>
    </dl>
  );
}

function SubjectCard({
  workspace,
  subject,
  apply,
  today,
  library,
  mastery,
}: {
  workspace: AcademicWorkspace;
  subject: Subject;
  apply: Apply;
  today: string;
  library: StudioLibrary;
  mastery: ChapterMasteryStore | null;
}) {
  const chapters = chaptersOf(workspace, subject.id);
  const documentCount = workspace.documentLinks.filter((link) => link.subjectId === subject.id).length;
  const summary = chapterSummary(workspace, subject.id);
  const grades = workspace.grades.filter((grade) => grade.subjectId === subject.id);
  const official = subjectAverage(workspace, subject.id, ["OFFICIAL"]);
  const archived = subject.status === "ARCHIVED";

  function submit(handler: (form: HTMLFormElement) => MutationResult, success?: string) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (apply(handler(form), success)) form.reset();
    };
  }

  return (
    <details className="group rounded-xl border border-slate-200 bg-slate-50/50 open:bg-white">
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
        <span className="font-semibold text-slate-950">
          {subject.title}
          {subject.code ? <span className="ml-2 font-normal text-slate-500">{subject.code}</span> : null}
          {archived ? <span className="ml-2 rounded bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">Archivée</span> : null}
        </span>
        <span className="text-xs text-slate-600">
          Coef. {subject.coefficient ?? "inconnu"} · Moyenne officielle : {averageLabel(official)} · Chapitres révisés : {summary.REVIEWED}/{summary.total} · Documents : {documentCount}
        </span>
      </summary>

      <div className="space-y-5 border-t border-slate-200 px-4 py-4">
        <form
          className="grid gap-3 sm:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            apply(
              updateSubject(workspace, ctx, subject.id, {
                title: formText(form, "title"),
                teacher: formText(form, "teacher"),
                domain: formText(form, "domain"),
                coefficient: formText(form, "coefficient"),
              }),
              "Matière mise à jour.",
            );
          }}
        >
          <Field label="Nom"><input name="title" defaultValue={subject.title} required className={inputClass} /></Field>
          <Field label="Enseignant"><input name="teacher" defaultValue={subject.teacher ?? ""} className={inputClass} /></Field>
          <Field label="Domaine"><input name="domain" defaultValue={subject.domain ?? ""} className={inputClass} /></Field>
          <Field label="Coefficient"><input name="coefficient" type="number" min="0" step="0.5" defaultValue={subject.coefficient ?? ""} className={inputClass} /></Field>
          <div className="flex flex-wrap gap-2 sm:col-span-4">
            <button type="submit" className={buttonClass}>Enregistrer</button>
            <button
              type="button"
              className={ghostButtonClass}
              onClick={() => apply(setSubjectStatus(workspace, ctx, subject.id, archived ? "ACTIVE" : "ARCHIVED"), archived ? "Matière restaurée." : "Matière archivée (rien n'est supprimé).")}
            >
              {archived ? <ArchiveRestore className="size-4" aria-hidden="true" /> : <Archive className="size-4" aria-hidden="true" />}
              {archived ? "Restaurer" : "Archiver"}
            </button>
          </div>
        </form>

        <div>
          <h3 className="text-sm font-semibold text-slate-950">
            Chapitres <span className="font-normal text-slate-500">(progression déclarée ; la maîtrise est estimée à partir de vos séances d'entraînement)</span>
          </h3>
          <ul className="mt-2 space-y-2">
            {chapters.map((chapter) => {
              const estimate = estimateMastery(mastery ? chapterEvidence(mastery, chapter.id) : [], mastery ? chapterContests(mastery, chapter.id) : []);
              return (
              <li key={chapter.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <span className="text-sm">{chapter.order}. {chapter.title}</span>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="sr-only">Progression de {chapter.title}</span>
                  <select
                    value={chapter.progress}
                    onChange={(event) => apply(setChapterProgress(workspace, chapter.id, event.target.value as ChapterProgress))}
                    className="min-h-11 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                  >
                    {CHAPTER_PROGRESS.map((progress) => (
                      <option key={progress} value={progress}>{PROGRESS_LABELS[progress]}</option>
                    ))}
                  </select>
                </label>
                <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <p className="text-xs text-slate-600" title={estimate.reasons.join(" ")}>
                    Maîtrise estimée : <span className="font-semibold text-slate-900">{MASTERY_LABELS[estimate.level]}</span>
                    {estimate.level === "NOT_EVALUATED" ? null : ` · confiance ${CONFIDENCE_LABELS[estimate.confidence]} · ${estimate.correctItems}/${estimate.answeredItems} bonnes réponses${estimate.explanationDemonstrated ? " · explication démontrée" : ""}`}
                  </p>
                  <Link
                    href={`/academic/practice?subject=${encodeURIComponent(subject.id)}&chapter=${encodeURIComponent(chapter.id)}`}
                    className={ghostButtonClass}
                  >
                    S'entraîner sur ce chapitre
                  </Link>
                </div>
                <form
                  key={`${chapter.id}:${chapter.notions.join("|")}`}
                  className="flex w-full flex-wrap gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    apply(setChapterNotions(workspace, chapter.id, formText(event.currentTarget, "notions")), "Notions enregistrées.");
                  }}
                >
                  <label className="min-w-0 flex-1 text-xs text-slate-600">
                    Notions clés (séparées par des virgules)
                    <input name="notions" defaultValue={chapter.notions.join(", ")} placeholder="ex. encapsulation, TCP, UDP" className={`${inputClass} mt-1`} />
                  </label>
                  <button type="submit" className={`${ghostButtonClass} self-end`}>Enregistrer les notions</button>
                </form>
              </li>
              );
            })}
          </ul>
          <form className="mt-2 flex flex-wrap gap-2" onSubmit={submit((form) => addChapter(workspace, ctx, subject.id, { title: formText(form, "title") }))}>
            <label className="min-w-0 flex-1">
              <span className="sr-only">Titre du nouveau chapitre</span>
              <input name="title" required placeholder="Nouveau chapitre" className={inputClass} />
            </label>
            <button type="submit" className={ghostButtonClass}><Plus className="size-4" aria-hidden="true" />Chapitre</button>
          </form>
        </div>

        <SubjectDocuments workspace={workspace} subject={subject} library={library} apply={apply} />

        <div>
          <h3 className="text-sm font-semibold text-slate-950">Examens</h3>
          <ul className="mt-2 space-y-2">
            {subject.examDates.map((exam) => (
              <li key={exam.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                <span>
                  {exam.label} — <time dateTime={exam.on}>{new Date(`${exam.on}T00:00:00`).toLocaleDateString("fr-FR")}</time>
                  {exam.on < today ? <span className="ml-2 text-xs text-slate-500">(passé)</span> : null}
                </span>
                <button type="button" className={ghostButtonClass} aria-label={`Retirer l'examen ${exam.label}`} onClick={() => apply(removeExamDate(workspace, ctx, subject.id, exam.id))}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <form className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_auto]" onSubmit={submit((form) => addExamDate(workspace, ctx, subject.id, { label: formText(form, "label"), on: formText(form, "on") }))}>
            <label><span className="sr-only">Intitulé de l'examen</span><input name="label" required placeholder="Partiel, contrôle continu…" className={inputClass} /></label>
            <label><span className="sr-only">Date de l'examen</span><input name="on" type="date" required className={inputClass} /></label>
            <button type="submit" className={ghostButtonClass}><Plus className="size-4" aria-hidden="true" />Examen</button>
          </form>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-slate-950">Notes</h3>
          <ul className="mt-2 space-y-2">
            {grades.map((grade) => (
              <li key={grade.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                <span>
                  {grade.label} : {grade.value}/{grade.outOf}
                  {grade.weight !== null ? ` · poids ${grade.weight}` : ""}{" "}
                  <span className={grade.kind === "OFFICIAL" ? "rounded bg-emerald-100 px-2 py-0.5 text-xs text-emerald-900" : "rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900"}>
                    {grade.kind === "OFFICIAL" ? "Officielle" : "Estimée"}
                  </span>
                </span>
                <button
                  type="button"
                  className={ghostButtonClass}
                  aria-label={`Supprimer la note ${grade.label}`}
                  onClick={() => {
                    if (window.confirm(`Supprimer la note « ${grade.label} » ? Cette action est définitive.`)) apply(removeGrade(workspace, grade.id), "Note supprimée.");
                  }}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-2 grid gap-2 sm:grid-cols-3 lg:grid-cols-7"
            onSubmit={submit((form) =>
              recordGrade(workspace, ctx, {
                subjectId: subject.id,
                label: formText(form, "label"),
                value: formText(form, "value"),
                outOf: formText(form, "outOf"),
                weight: formText(form, "weight"),
                kind: formText(form, "kind") as GradeKind,
                recordedOn: formText(form, "recordedOn"),
              }),
            )}
          >
            <label className="lg:col-span-2"><span className="sr-only">Intitulé de la note</span><input name="label" required placeholder="Intitulé" className={inputClass} /></label>
            <label><span className="sr-only">Note obtenue</span><input name="value" type="number" min="0" step="any" required placeholder="Note" className={inputClass} /></label>
            <label><span className="sr-only">Sur</span><input name="outOf" type="number" min="0" step="any" required defaultValue={workspace.rules.scale ?? 20} placeholder="Sur" className={inputClass} /></label>
            <label><span className="sr-only">Poids</span><input name="weight" type="number" min="0" step="any" placeholder="Poids" className={inputClass} /></label>
            <label>
              <span className="sr-only">Type de note</span>
              <select name="kind" defaultValue="OFFICIAL" className={inputClass}>
                <option value="OFFICIAL">Officielle</option>
                <option value="ESTIMATED">Estimée</option>
              </select>
            </label>
            <label><span className="sr-only">Date</span><input name="recordedOn" type="date" required defaultValue={today} className={inputClass} /></label>
            <button type="submit" className={`${ghostButtonClass} sm:col-span-3 lg:col-span-7`}><Plus className="size-4" aria-hidden="true" />Ajouter la note</button>
          </form>
        </div>
      </div>
    </details>
  );
}

function unitLabel(document: StudioDocumentRef): string {
  const plural = document.unitCount > 1 ? "s" : "";
  return document.unit === "section" ? `${document.unitCount} section${plural}` : `${document.unitCount} page${plural}`;
}

function SubjectDocuments({ workspace, subject, library, apply }: { workspace: AcademicWorkspace; subject: Subject; library: StudioLibrary; apply: Apply }) {
  const chapters = chaptersOf(workspace, subject.id);
  const linked = resolveDocumentLinks(workspace, subject.id, library.documents);
  const available = linkableDocuments(workspace, subject.id, library.documents);
  const suggestions = suggestDocuments(workspace, subject, library.documents);

  function link(document: StudioDocumentRef, chapterId: string | null) {
    apply(linkDocument(workspace, ctx, { subjectId: subject.id, chapterId, documentId: document.id, documentTitle: document.title }), `« ${document.title} » rattaché.`);
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-950">
        Documents du cours <span className="font-normal text-slate-500">(bibliothèque du Learning Studio, sur cet appareil)</span>
      </h3>

      {linked.length ? (
        <ul className="mt-2 space-y-2">
          {linked.map(({ link: item, chapter, document }) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <FileText className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{document?.title ?? item.documentTitle}</span>
                  <span className="block text-xs text-slate-500">
                    {document ? unitLabel(document) : null}
                    {document === null && library.status === "ready" ? (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900">Absent du Studio (supprimé ou importé sur un autre appareil)</span>
                    ) : null}
                  </span>
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <label className="text-xs text-slate-600">
                  <span className="sr-only">Chapitre de {item.documentTitle}</span>
                  <select
                    value={item.chapterId ?? ""}
                    onChange={(event) => apply(setDocumentLinkChapter(workspace, item.id, event.target.value || null))}
                    className="min-h-11 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                  >
                    <option value="">Toute la matière</option>
                    {chapters.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>{candidate.order}. {candidate.title}</option>
                    ))}
                  </select>
                </label>
                {document ? (
                  <Link href={`/studio?doc=${encodeURIComponent(document.id)}`} className={ghostButtonClass}>
                    <ExternalLink className="size-4" aria-hidden="true" />Ouvrir
                  </Link>
                ) : null}
                <button
                  type="button"
                  className={ghostButtonClass}
                  aria-label={`Retirer le rattachement de ${item.documentTitle}`}
                  onClick={() => apply(unlinkDocument(workspace, item.id), "Rattachement retiré (le document reste dans le Studio).")}
                >
                  <Unlink className="size-4" aria-hidden="true" />
                </button>
              </span>
              {chapter === null && item.chapterId !== null ? <span className="w-full text-xs text-amber-800">Chapitre introuvable.</span> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {library.status === "loading" ? <p className="mt-2 text-sm text-slate-500" role="status">Chargement des documents du Studio…</p> : null}
      {library.status === "unavailable" ? (
        <p className="mt-2 text-sm text-amber-800">La bibliothèque du Studio est inaccessible dans ce navigateur (stockage IndexedDB indisponible).</p>
      ) : null}
      {library.status === "ready" && library.documents.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600">
          Aucun document importé.{" "}
          <Link href="/studio" className="font-medium text-emerald-800 underline underline-offset-2">Importez vos supports dans le Studio</Link>, puis rattachez-les ici.
        </p>
      ) : null}

      {suggestions.length ? (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
          <p className="text-xs font-medium text-emerald-900">Suggestions : documents classés « {subject.title} » dans le Studio</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((document) => (
              <button key={document.id} type="button" className={ghostButtonClass} onClick={() => link(document, null)}>
                <Link2 className="size-4" aria-hidden="true" />Rattacher « {document.title} »
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {available.length ? (
        <form
          className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const document = available.find((candidate) => candidate.id === formText(form, "documentId"));
            if (!document) return;
            link(document, formText(form, "chapterId") || null);
            form.reset();
          }}
        >
          <label>
            <span className="sr-only">Document à rattacher</span>
            <select name="documentId" required className={inputClass} defaultValue="">
              <option value="" disabled>Choisir un document du Studio…</option>
              {available.map((document) => (
                <option key={document.id} value={document.id}>
                  {document.title}{document.subjectLabel ? ` — ${document.subjectLabel}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Chapitre</span>
            <select name="chapterId" className={inputClass} defaultValue="">
              <option value="">Toute la matière</option>
              {chapters.map((chapter) => (
                <option key={chapter.id} value={chapter.id}>{chapter.order}. {chapter.title}</option>
              ))}
            </select>
          </label>
          <button type="submit" className={ghostButtonClass}><Link2 className="size-4" aria-hidden="true" />Rattacher</button>
        </form>
      ) : null}
    </div>
  );
}
