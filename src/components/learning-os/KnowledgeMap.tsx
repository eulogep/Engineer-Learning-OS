"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { knowledgeMap, STAR_LABELS, type StarState } from "@/main/knowledge-map";
import { cn } from "@/lib/utils";
import { useLearnerData } from "./useLearnerData";

/**
 * A star's shape carries its state on its own (WCAG 1.4.1: never colour alone):
 * dashed ring → dot → ring → half → full → full with sparkle.
 */
export function StarGlyph({ state, size = 44 }: { state: StarState; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 44 44" className="shrink-0 overflow-visible">
      {state === "UNPREPARED" ? <circle cx="22" cy="22" r="7" fill="none" stroke="#aeb7cc" strokeWidth="1.5" strokeDasharray="3 3" /> : null}
      {state === "UNTESTED" ? <circle cx="22" cy="22" r="6" fill="#7a849e" /> : null}
      {state === "DISCOVERY" ? <circle cx="22" cy="22" r="8" fill="none" stroke="#f5c15c" strokeWidth="2" /> : null}
      {state === "ACQUIRING" ? (
        <>
          <circle cx="22" cy="22" r="9" fill="none" stroke="#f5c15c" strokeWidth="2" />
          <path d="M22 13 A9 9 0 0 0 22 31 Z" fill="#f5c15c" />
        </>
      ) : null}
      {state === "UNDERSTOOD" || state === "RETAINED" ? (
        <>
          <circle cx="22" cy="22" r="18" fill="#f5c15c" opacity="0.18" />
          <circle cx="22" cy="22" r="10" fill="#f5c15c" />
        </>
      ) : null}
      {state === "RETAINED" ? <path d="M22 0 V8 M22 36 V44 M0 22 H8 M36 22 H44" stroke="#f5c15c" strokeWidth="2" strokeLinecap="round" /> : null}
    </svg>
  );
}

const OFFSETS = ["md:translate-y-0", "md:-translate-y-4", "md:translate-y-3", "md:-translate-y-2", "md:translate-y-4"];
const LEGEND: StarState[] = ["UNPREPARED", "UNTESTED", "DISCOVERY", "ACQUIRING", "UNDERSTOOD", "RETAINED"];

/** Progrès: "Ma carte du savoir" — the learner's own subjects and chapters as constellations. */
export function KnowledgeMap() {
  const data = useLearnerData();
  if (data === null) return <p role="status" className="text-sm text-slate-600">Chargement de ta carte…</p>;
  const map = knowledgeMap(data.workspace, data.mastery, data.today);

  return (
    <section aria-labelledby="map-heading" className="overflow-hidden rounded-3xl bg-night text-[#e8ecf5]">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-night-line px-6 py-6 sm:px-8">
        <div className="space-y-1">
          <h1 id="map-heading" className="font-display text-3xl font-bold">Ma carte du savoir</h1>
          <p className="max-w-xl text-sm text-moon">Chaque chapitre est une étoile : plus elle est pleine, mieux tu le maîtrises. Touche une étoile pour t’entraîner.</p>
        </div>
      </header>

      {map.length === 0 ? (
        <div className="space-y-4 px-6 py-10 sm:px-8">
          <p className="max-w-lg text-base">Ta carte est encore vide. Ajoute une matière et ses chapitres : chacun deviendra une étoile qui s’allume à mesure que tu progresses.</p>
          <Link href="/academic" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-starlight px-5 text-sm font-bold text-night focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-starlight focus-visible:ring-offset-2 focus-visible:ring-offset-night">
            Ajouter mes cours <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-night-line">
          {map.map((row) => (
            <section key={row.subjectId} aria-label={`Constellation ${row.title}`} className="space-y-6 px-6 py-7 sm:px-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-xl font-bold">{row.title}</h2>
                <p className="text-sm text-moon">
                  {row.summary}
                  {row.exam ? (
                    <span className="ml-3 font-hand text-xl text-starlight">
                      {row.exam.label} {row.exam.inDays === 0 ? "aujourd’hui" : `dans ${row.exam.inDays} j`}
                    </span>
                  ) : null}
                </p>
              </div>
              {row.stars.length === 0 ? (
                <Link href="/academic" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-starlight underline underline-offset-4">
                  Ajouter des chapitres
                </Link>
              ) : (
                <ol className="relative grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:flex md:justify-between md:gap-3 md:pt-4">
                  <span aria-hidden="true" className="absolute left-6 right-6 top-[38px] hidden h-px bg-night-line md:block" />
                  {row.stars.map((star, index) => (
                    <li key={star.chapterId} className={cn("relative md:flex-1", OFFSETS[index % OFFSETS.length])}>
                      <Link
                        href={star.href}
                        aria-label={`${star.title} — ${star.label}. ${star.action}`}
                        className="group flex min-h-11 flex-col items-start gap-1 rounded-xl p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-starlight md:items-center md:text-center"
                      >
                        <span className="rounded-full bg-night transition-transform group-hover:scale-110 motion-reduce:transition-none">
                          <StarGlyph state={star.state} />
                        </span>
                        <span className="text-sm font-medium leading-tight">{star.title}</span>
                        <span className={cn("text-xs", star.state === "UNTESTED" || star.state === "UNPREPARED" ? "text-moon" : "text-starlight")}>{star.label}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          ))}
        </div>
      )}

      <footer className="border-t border-night-line px-6 py-5 sm:px-8">
        <h2 className="sr-only">Légende</h2>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-moon">
          {LEGEND.map((state) => (
            <li key={state} className="flex items-center gap-1.5">
              <StarGlyph state={state} size={22} />
              {STAR_LABELS[state]}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-moon">Estimation à partir de tes séances : un QCM montre que tu reconnais une notion, pas que tu sais l’appliquer.</p>
      </footer>
    </section>
  );
}
