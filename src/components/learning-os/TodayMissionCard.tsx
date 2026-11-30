"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock3, FileSpreadsheet, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { excelLevel1Mission } from "@/modules/mission-runtime/excel-level-1-mission";
import { useMissionRuntimeStore } from "@/modules/mission-runtime/store";

export function TodayMissionCard() {
  const { attempts, hydrated, markHydrated, prepare } = useMissionRuntimeStore();
  useEffect(() => { void Promise.resolve(useMissionRuntimeStore.persist.rehydrate()).then(markHydrated); }, [markHydrated]);
  useEffect(() => { if (hydrated && !attempts[excelLevel1Mission.id]) prepare(excelLevel1Mission); }, [attempts, hydrated, prepare]);
  const attempt = attempts[excelLevel1Mission.id];
  const status = hydrated ? attempt?.status ?? "READY" : "READY";
  const statusLabel = status === "COMPLETED" ? "TERMINÉE" : status === "IN_PROGRESS" || status === "PAUSED" ? "À REPRENDRE" : "PRÊTE";
  const detail = status === "COMPLETED" ? "Compétence pratiquée" : status === "IN_PROGRESS" || status === "PAUSED" ? `Étape ${attempt!.currentStepIndex + 1} sur ${excelLevel1Mission.steps.length}` : "Prête à démarrer";
  const action = status === "COMPLETED" ? "Voir ma progression" : status === "IN_PROGRESS" || status === "PAUSED" ? "Reprendre la mission" : "Commencer la mission";
  const actionHref = status === "COMPLETED" ? "/progress" : "/learn/excel-csv-foundations-level-1";

  return (
    <article aria-labelledby="mission-title" className="relative rounded-md border border-rule bg-white px-5 py-6 text-slate-950 sm:px-7">
      <div className="relative grid gap-8 lg:grid-cols-[1fr_17rem] lg:items-end">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2"><Badge className="border border-rule bg-paper text-slate-800 hover:bg-paper"><CheckCircle2 aria-hidden="true" />{statusLabel}</Badge><span className="inline-flex items-center gap-1.5 text-sm text-slate-600"><Clock3 className="size-4" aria-hidden="true" />20 min</span></div>
          <div className="space-y-3"><p className="font-hand text-xl text-clay">Mission du jour</p><h2 id="mission-title" className="max-w-3xl font-display text-2xl font-bold">Excel CSV Foundations</h2><p className="text-base font-medium text-slate-800">Niveau 1 — Import CSV</p><p className="max-w-2xl text-sm leading-6 text-slate-700">Importer un CSV avec le bon délimiteur, vérifier ses cinq colonnes et repérer une valeur manquante.</p></div>
          <div className="flex items-start gap-3 rounded-md bg-paper p-4"><Target className="mt-0.5 size-5 shrink-0 text-ink" aria-hidden="true" /><div><p className="text-sm font-semibold">Pourquoi cette mission ?</p><p className="mt-1 text-sm leading-6 text-slate-700">Cette mission cible ton principal blocage observé pendant la baseline : importer correctement un fichier CSV dans Excel.</p></div></div>
        </div>
        <div className="rounded-md border border-rule p-5"><div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-md bg-paper text-ink"><FileSpreadsheet className="size-5" aria-hidden="true" /></span><div><p className="text-xs uppercase tracking-[0.15em] text-slate-600">Statut</p><p className="font-semibold">{detail}</p></div></div><Button asChild size="lg" className="mt-5 w-full bg-ink text-white hover:bg-ink-deep"><Link href={actionHref}>{action}<ArrowRight aria-hidden="true" /></Link></Button><p className="mt-3 text-center text-xs leading-5 text-slate-600">Tes réponses et ta progression restent sur cet appareil.</p></div>
      </div>
    </article>
  );
}
