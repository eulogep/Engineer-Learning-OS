"use client";

import { useMemo, useSyncExternalStore } from "react";
import { ACADEMIC_WORKSPACE_STORAGE_KEY, loadWorkspace, type AcademicWorkspace } from "@/modules/academic-management";
import { CHAPTER_MASTERY_STORAGE_KEY, loadStore, type ChapterMasteryStore } from "@/modules/chapter-mastery";
import { STUDIO_STATE_KEY, readStudioState, type StudioState } from "@/modules/learning-studio/core";
import { LEARNER_DOCUMENTS_CHANGED_EVENT } from "@/main/learner-documents";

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

export type LearnerData = Readonly<{ workspace: AcademicWorkspace; mastery: ChapterMasteryStore; studio: StudioState; today: string }>;

export function localDay(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * The learner's academic workspace, practice evidence and Studio flashcards from this browser,
 * refreshed when another tab or the SQLite sync replaces them. Null during server rendering.
 */
export function useLearnerData(): LearnerData | null {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => KEYS.map((key) => storage()?.getItem(key) ?? "").join("\u0000"),
    () => null,
  );
  return useMemo(() => {
    if (snapshot === null) return null;
    const store = storage();
    return { workspace: loadWorkspace(store).workspace, mastery: loadStore(store).store, studio: readStudioState(store), today: localDay() };
  }, [snapshot]);
}
