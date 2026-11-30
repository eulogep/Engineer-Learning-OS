"use client";

import "@/shared/zod-config";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { BarChart3, BookMarked, BookOpenCheck, Brain, CalendarRange, DatabaseBackup, FileCheck2, GraduationCap, House, Languages, LibraryBig, MoreHorizontal, NotebookPen, RotateCcw, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { LearningRecordBridge } from "@/components/learning-records/LearningRecordBridge";
import { ReviewRecordBridge } from "@/components/review-engine/ReviewRecordBridge";
import { TechnicalEnglishRecordBridge } from "@/components/technical-english/TechnicalEnglishRecordBridge";
import { VisualLearningRecordBridge } from "@/components/visual-learning/VisualLearningRecordBridge";
import { CanonicalLearningHistoryBridge } from "@/components/learning-history/CanonicalLearningHistoryBridge";
import { RemoteSyncBridge } from "@/components/learning-history/RemoteSyncBridge";
import { RemoteModeBadge } from "@/components/learning-history/RemoteModeBadge";
import { DailyEnglishRecordBridge } from "@/components/daily-mission/DailyEnglishRecordBridge";
import { ServiceWorkerRegistration } from "@/components/app-shell/ServiceWorkerRegistration";
import { AgentAutoSync } from "@/components/learner-snapshot/AgentAutoSync";
import { LearnerStoreSync } from "@/components/learner-store/LearnerStoreSync";

/** AGPL-3.0 §13: users interacting with the app must be offered its corresponding source. */
const SOURCE_REPOSITORY_URL = "https://github.com/eulogep/Engineer-Learning-OS";

type NavItem = { href: string; label: string; icon: LucideIcon; hint?: string };

/**
 * Five primary destinations (product addendum §11): the number of backend modules does not
 * decide the number of menus. "Planning" is not listed because no planner exists yet: a menu
 * entry without a working feature would be a fake button.
 */
const primaryItems: NavItem[] = [
  { href: "/", label: "Accueil", icon: House },
  { href: "/academic", label: "Mes cours", icon: GraduationCap },
  { href: "/learn", label: "Apprendre", icon: BookOpenCheck },
  { href: "/review", label: "Réviser", icon: RotateCcw },
  { href: "/progress", label: "Progrès", icon: BarChart3 },
];

/** Secondary spaces: still one click away, without crowding the main navigation. */
const secondaryItems: NavItem[] = [
  { href: "/studio", label: "Studio", icon: Brain, hint: "Importer un cours, poser des questions" },
  { href: "/daily-english", label: "Daily English", icon: Languages, hint: "Anglais au quotidien" },
  { href: "/subjects", label: "Programme réseaux", icon: LibraryBig },
  { href: "/semester", label: "Semestre", icon: CalendarRange },
  { href: "/sources", label: "Sources", icon: BookMarked },
  { href: "/notebooklm", label: "NotebookLM", icon: Sparkles },
  { href: "/evidence", label: "Preuves", icon: FileCheck2 },
  { href: "/data", label: "Mes données", icon: DatabaseBackup, hint: "Sauvegarde, export" },
];

const allItems = [...primaryItems, ...secondaryItems];

/** The brand mark: one lit star (the knowledge map's "understood" glyph). */
function BrandStar() {
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="10" fill="#f5c15c" opacity="0.2" />
      <circle cx="12" cy="12" r="5.5" fill="#f5c15c" />
      <path d="M12 0.5V4 M12 20v3.5 M0.5 12H4 M20 12h3.5" stroke="#f5c15c" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function active(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function Navigation({ pathname, items, label, compact = false }: { pathname: string; items: NavItem[]; label: string; compact?: boolean }) {
  return (
    <nav aria-label={label} className="space-y-1">
      {items.map((item) => {
        const selected = active(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link key={item.href} href={item.href} title={item.hint} aria-current={selected ? "page" : undefined} className={cn(
            "group flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2",
            compact ? "py-1.5 text-[13px]" : "py-2.5 text-sm",
            selected ? "bg-ink text-white" : compact ? "text-slate-600 hover:bg-paper hover:text-slate-950" : "text-slate-700 hover:bg-paper hover:text-slate-950",
          )}>
            <Icon className={cn("size-[1.125rem]", selected ? "text-highlight" : "text-slate-400 group-hover:text-ink")} aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function pageLabel(pathname: string) {
  if (pathname.startsWith("/learn/excel-csv")) return "Fiche mission";
  if (pathname.startsWith("/academic/practice")) return "Entraînement";
  return allItems.find((item) => active(pathname, item.href))?.label ?? "Engineer Learning OS";
}

/** Mobile: five destinations at the bottom of the screen, within thumb reach (safe area aware). */
function BottomNavigation({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Navigation principale (mobile)" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-rule bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {primaryItems.map((item) => {
        const selected = active(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link key={item.href} href={item.href} aria-current={selected ? "page" : undefined} className={cn(
            "flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink",
            selected ? "font-semibold text-ink" : "text-slate-600",
          )}>
            <Icon className={cn("size-5", selected ? "text-ink" : "text-slate-400")} aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Mobile: the secondary spaces behind a "Plus" disclosure (no script needed). */
function MoreMenu({ pathname }: { pathname: string }) {
  return (
    <details className="relative md:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-md border border-rule bg-white px-3 text-sm font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink">
        <MoreHorizontal className="size-4" aria-hidden="true" />Plus
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-64 rounded-md border border-rule bg-white p-2 shadow-lg">
        <Navigation pathname={pathname} items={secondaryItems} label="Autres espaces (mobile)" compact />
      </div>
    </details>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  return (
    <div className="min-h-screen bg-paper text-slate-950">
      <LearningRecordBridge />
      <DailyEnglishRecordBridge />
      <ReviewRecordBridge />
      <TechnicalEnglishRecordBridge />
      <VisualLearningRecordBridge />
      <CanonicalLearningHistoryBridge />
      <RemoteSyncBridge />
      <ServiceWorkerRegistration />
      <AgentAutoSync />
      <LearnerStoreSync />
      <a href="#main-content" className="fixed left-4 top-4 z-[100] -translate-y-24 rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white shadow-lg transition-transform focus:translate-y-0 focus:outline-none focus:ring-2 focus:ring-highlight focus:ring-offset-2">Aller au contenu</a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 border-r border-rule bg-[#fbf9f4] px-4 py-5 md:flex md:flex-col lg:w-64 lg:px-5">
        <Link href="/" className="flex items-center gap-3 rounded-md px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink" aria-label="Engineer Learning OS — Accueil">
          <span className="grid size-10 place-items-center rounded-md bg-night"><BrandStar /></span>
          <span><span className="block font-display text-base font-bold leading-tight">Engineer Learning</span><span className="block font-hand text-lg leading-none text-clay">mon carnet de cours</span></span>
        </Link>
        <div className="mt-8 flex-1 overflow-y-auto">
          <Navigation pathname={pathname} items={primaryItems} label="Navigation principale" />
          <div className="my-5 border-t border-rule" />
          <p className="mb-2 px-3 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500">Autres espaces</p>
          <Navigation pathname={pathname} items={secondaryItems} label="Autres espaces" compact />
        </div>
      </aside>

      <div className="md:pl-60 lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-rule bg-paper/90 backdrop-blur-xl">
          <div className="flex min-h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-9">
            <div><p className="font-display text-base font-bold">{pageLabel(pathname)}</p><p className="text-xs text-slate-600">Tes données restent sur cet ordinateur</p></div>
            <div className="flex items-center gap-2">
              <RemoteModeBadge />
              <MoreMenu pathname={pathname} />
            </div>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="mx-auto min-h-[calc(100vh-4rem)] max-w-7xl px-4 py-7 outline-none sm:px-6 sm:py-9 lg:px-9 lg:py-10">{children}</main>
        <footer className="mx-auto max-w-7xl px-4 pb-28 text-xs text-slate-600 sm:px-6 md:pb-8 lg:px-9">
          Engineer Learning OS — logiciel libre sous licence{" "}
          <a href={`${SOURCE_REPOSITORY_URL}/blob/main/LICENSE`} className="underline underline-offset-2 hover:text-slate-800">AGPL-3.0</a>
          {" · "}
          <a href={SOURCE_REPOSITORY_URL} className="underline underline-offset-2 hover:text-slate-800">Code source</a>
        </footer>
      </div>
      <BottomNavigation pathname={pathname} />
    </div>
  );
}
