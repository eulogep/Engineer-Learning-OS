import Link from "next/link";
import { ArrowRight, BookOpenCheck, Sparkles } from "lucide-react";
import { TodayMissionCard } from "@/components/learning-os/TodayMissionCard";
import { RuntimeResumeCard } from "@/components/mission-runtime/RuntimeResumeCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TodayReviewCard } from "@/components/review-engine/TodayReviewCard";
import { PedagogicalNextActionCard } from "@/components/scientific-pedagogy/PedagogicalPolicyCards";
import { SemesterTodayCard } from "@/components/current-semester/CurrentSemesterViews";
import { TodayPlanCard } from "@/components/learning-os/TodayPlanCard";

export default function TodayPage() {
  const today = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return (
    <div className="space-y-8">
      <section aria-labelledby="today-heading" className="space-y-2">
        <p className="font-hand text-2xl text-clay first-letter:uppercase">{today}</p>
        <h1 id="today-heading" className="max-w-3xl font-display text-3xl font-bold leading-tight tracking-tight text-slate-950 sm:text-4xl">
          Ne révise plus au hasard : voici quoi faire aujourd’hui.
        </h1>
      </section>
      <TodayPlanCard />
      <h2 className="border-t border-rule pt-6 font-hand text-3xl text-slate-800">Autres activités</h2>
      <SemesterTodayCard />
      <TodayMissionCard />
      <RuntimeResumeCard />
      <section aria-label="Continuer et réviser" className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <Card className="border-slate-200/80 bg-white shadow-sm">
          <CardHeader className="gap-3 sm:grid-cols-[1fr_auto]">
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700"><BookOpenCheck className="size-4" aria-hidden="true" />Continuer à apprendre</p>
              <CardTitle className="text-xl">Daily English</CardTitle>
              <p className="max-w-xl text-sm leading-6 text-slate-600">Une courte séance d’anglais : vocabulaire, prononciation et expression orale.</p>
            </div>
            <Button asChild variant="outline"><Link href="/daily-english">Ouvrir<ArrowRight aria-hidden="true" /></Link></Button>
          </CardHeader>
        </Card>
        <TodayReviewCard />
      </section>
      <PedagogicalNextActionCard />
      <Card className="overflow-hidden border-0 bg-night text-[#e8ecf5] shadow-none">
        <CardContent className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-starlight"><Sparkles className="size-4" aria-hidden="true" />Progression</p>
            <h2 className="font-display text-xl font-bold">Ta progression reste reliée à des preuves réelles.</h2>
            <p className="max-w-2xl text-sm leading-6 text-moon">Vois ce que tu maîtrises et pourquoi : chaque niveau s’appuie sur des exercices réels, sans score artificiel.</p>
          </div>
          <Button asChild variant="secondary"><Link href="/progress">Voir mes progrès</Link></Button>
        </CardContent>
      </Card>
    </div>
  );
}
