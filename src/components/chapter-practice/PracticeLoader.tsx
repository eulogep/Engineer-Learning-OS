"use client";

import dynamic from "next/dynamic";

// Client-only: the session, the workspace and the Studio library live in browser storage.
export const PracticeLoader = dynamic(() => import("./ChapterPracticeView").then((module) => module.ChapterPracticeView), {
  ssr: false,
  loading: () => <p className="text-sm text-slate-500">Chargement de l'entraînement…</p>,
});
