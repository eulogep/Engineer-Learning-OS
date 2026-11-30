"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import {
  LEARNER_DOCUMENTS,
  LEARNER_DOCUMENTS_CHANGED_EVENT,
  LEARNER_DOCUMENT_LOCAL_WRITE_EVENT,
  learnerDocumentKind,
} from "@/main/learner-documents";
import { markLocalWrite, readSyncMeta, syncAll, syncMetaKey, type SyncDeps } from "@/main/learner-store-sync";

const SYNC_META_EVENT = "elos:learner-sync-meta";

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function deps(store: Storage): SyncDeps {
  return {
    storage: {
      getItem: (key) => store.getItem(key),
      setItem: (key, value) => {
        store.setItem(key, value);
        if (key.endsWith(":sync")) window.dispatchEvent(new Event(SYNC_META_EVENT));
      },
    },
    fetch: (input, init) => window.fetch(input, init),
    now: () => new Date(),
    announce: (eventName) => window.dispatchEvent(new Event(eventName)),
  };
}

/** For views: call after a successful local save of a learner document. */
export function announceLocalWrite(key: string): void {
  const kind = learnerDocumentKind(key);
  const store = storage();
  if (!kind || !store) return;
  markLocalWrite(store, kind);
  window.dispatchEvent(new Event(SYNC_META_EVENT));
  window.dispatchEvent(new CustomEvent(LEARNER_DOCUMENT_LOCAL_WRITE_EVENT, { detail: key }));
}

/**
 * Invisible bridge mounted once in the app shell: synchronises on load, after each local
 * write (debounced), when the tab becomes visible again and when the network returns.
 */
export function LearnerStoreSync() {
  useEffect(() => {
    const store = storage();
    if (!store) return;
    let running = false;
    let queued = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const run = async () => {
      if (running) {
        queued = true;
        return;
      }
      running = true;
      try {
        await syncAll(deps(store));
      } finally {
        running = false;
        if (queued) {
          queued = false;
          void run();
        }
      }
    };
    const soon = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void run(), 300);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") soon();
    };
    void run();
    window.addEventListener(LEARNER_DOCUMENT_LOCAL_WRITE_EVENT, soon);
    window.addEventListener("online", soon);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener(LEARNER_DOCUMENT_LOCAL_WRITE_EVENT, soon);
      window.removeEventListener("online", soon);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}

function subscribe(onChange: () => void) {
  window.addEventListener(SYNC_META_EVENT, onChange);
  window.addEventListener(LEARNER_DOCUMENTS_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(SYNC_META_EVENT, onChange);
    window.removeEventListener(LEARNER_DOCUMENTS_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Where a learner document is saved, in plain words; offers the copy kept after a conflict. */
export function LearnerStoreStatus({ documentKey }: { documentKey: string }) {
  const kind = learnerDocumentKind(documentKey);
  const raw = useSyncExternalStore(
    subscribe,
    () => (kind ? storage()?.getItem(syncMetaKey(kind)) ?? "" : ""),
    () => null,
  );
  if (!kind || raw === null) return null;
  const meta = readSyncMeta({ getItem: () => raw || null }, kind);
  // Plain words for the learner; the technical detail stays available on hover (progressive disclosure).
  const text = !meta
    ? "Vérification de la sauvegarde…"
    : meta.status === "SYNCED"
      ? meta.serverRevision === null
        ? "Rien à sauvegarder pour l'instant : tes données seront sauvegardées sur cet ordinateur dès ta première modification."
        : "Sauvegardé sur cet ordinateur."
      : meta.status === "PENDING"
        ? "Sauvegarde en cours…"
        : meta.status === "OFFLINE"
          ? "Sauvegarde sur l'ordinateur indisponible : tes données restent dans ce navigateur et seront sauvegardées dès que possible."
          : meta.status === "CONFLICT_RESOLVED"
            ? meta.message ?? "Une version plus récente a été gardée. Ta copie est conservée."
            : meta.message ?? "Sauvegarde refusée.";
  const detail = meta?.serverRevision ? `Base SQLite locale, révision ${meta.serverRevision}` : undefined;
  const tone = meta?.status === "SYNCED" ? "text-emerald-800" : meta?.status === "OFFLINE" || meta?.status === "PENDING" || !meta ? "text-slate-600" : "text-amber-900";

  function downloadConflictCopy() {
    const store = storage();
    const content = meta?.conflictBackupKey ? store?.getItem(meta.conflictBackupKey) : null;
    if (!content) return;
    const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${documentKey}-copie-locale.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <p role="status" title={detail} className={`flex flex-wrap items-center gap-2 text-xs ${tone}`}>
      {text}
      {meta?.status === "CONFLICT_RESOLVED" && meta.conflictBackupKey ? (
        <button type="button" onClick={downloadConflictCopy} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-amber-300 bg-white px-3 font-medium text-amber-900 hover:bg-amber-50">
          <Download className="size-4" aria-hidden="true" />Télécharger ma copie locale
        </button>
      ) : null}
    </p>
  );
}

export const SYNCED_DOCUMENT_KEYS = LEARNER_DOCUMENTS.map((kind) => kind.key);

/**
 * After local data was quarantined (corrupted cache replaced by an empty document), forget
 * the sync state so the next pass restores the database version instead of pushing the
 * empty document over it.
 */
export function forgetSyncState(key: string): void {
  const kind = learnerDocumentKind(key);
  const store = storage();
  if (!kind || !store) return;
  store.setItem(syncMetaKey(kind), "null");
  window.dispatchEvent(new Event(SYNC_META_EVENT));
  window.dispatchEvent(new CustomEvent(LEARNER_DOCUMENT_LOCAL_WRITE_EVENT, { detail: key }));
}
