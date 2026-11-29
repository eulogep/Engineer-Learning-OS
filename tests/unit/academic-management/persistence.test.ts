import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSemester, createSubject, createYear, emptyWorkspace } from "../../../src/modules/academic-management/core.ts";
import {
  ACADEMIC_WORKSPACE_STORAGE_KEY,
  loadWorkspace,
  parseWorkspaceExport,
  quarantineCorruptedWorkspace,
  saveWorkspace,
  serializeWorkspace,
  type KeyValueStorage,
} from "../../../src/modules/academic-management/persistence.ts";
import type { AcademicWorkspace, MutationResult } from "../../../src/modules/academic-management/types.ts";

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}

function ok(result: MutationResult): AcademicWorkspace {
  if (!result.ok) assert.fail(JSON.stringify(result.errors));
  return result.workspace;
}

function sample(): AcademicWorkspace {
  let next = 0;
  const ctx = { newId: () => `id-${++next}`, now: () => new Date("2026-10-01T08:00:00.000Z") };
  let ws = ok(createYear(emptyWorkspace(), ctx, { label: "Année test", startsOn: "2026-09-01", endsOn: "2027-08-31" }));
  ws = ok(createSemester(ws, ctx, { yearId: ws.years[0].id, label: "S1", startsOn: "2026-09-01", endsOn: "2027-01-31" }));
  return ok(createSubject(ws, ctx, { semesterId: ws.semesters[0].id, title: "Matière Alpha", coefficient: 2 }));
}

describe("academic management — export and import", () => {
  it("round-trips an export", () => {
    const ws = sample();
    const parsed = parseWorkspaceExport(serializeWorkspace(ws, new Date("2026-10-02T00:00:00.000Z")));
    assert.deepEqual(parsed, { ok: true, workspace: ws });
  });

  it("refuses invalid JSON, foreign formats and unknown schema versions", () => {
    assert.equal(parseWorkspaceExport("{nope").ok, false);
    assert.equal(parseWorkspaceExport(JSON.stringify({ format: "other", workspace: {} })).ok, false);
    const future = JSON.parse(serializeWorkspace(sample(), new Date()));
    future.workspace.schemaVersion = 99;
    assert.deepEqual(parseWorkspaceExport(JSON.stringify(future)), { ok: false, error: "Version de schéma non prise en charge." });
  });

  it("refuses malformed records and dangling references", () => {
    const malformed = JSON.parse(serializeWorkspace(sample(), new Date()));
    malformed.workspace.subjects[0].coefficient = "trois";
    assert.equal(parseWorkspaceExport(JSON.stringify(malformed)).ok, false);

    const dangling = JSON.parse(serializeWorkspace(sample(), new Date()));
    dangling.workspace.subjects[0].semesterId = "ghost";
    assert.deepEqual(parseWorkspaceExport(JSON.stringify(dangling)), { ok: false, error: "Contenu incohérent : référence vers un élément absent." });
  });

  it("ignores prototype-pollution keys in imported JSON", () => {
    const payload = JSON.parse(serializeWorkspace(sample(), new Date()));
    const text = JSON.stringify(payload).replace('"revision"', '"__proto__":{"polluted":true},"revision"');
    const parsed = parseWorkspaceExport(text);
    assert.equal(parsed.ok, true);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
  });
});

describe("academic management — local repository", () => {
  it("loads an empty workspace when nothing is stored or storage is unavailable", () => {
    assert.equal(loadWorkspace(memoryStorage()).status, "EMPTY");
    assert.equal(loadWorkspace(null).status, "EMPTY");
  });

  it("saves and reloads", () => {
    const storage = memoryStorage();
    const ws = sample();
    assert.deepEqual(saveWorkspace(storage, ws, 0), { ok: true });
    assert.deepEqual(loadWorkspace(storage), { status: "LOADED", workspace: ws });
  });

  it("refuses a save based on a stale revision (another tab wrote first)", () => {
    const storage = memoryStorage();
    const ws = sample();
    saveWorkspace(storage, ws, 0);
    assert.deepEqual(saveWorkspace(storage, { ...ws, revision: ws.revision + 1 }, 0), { ok: false, reason: "CONFLICT", currentRevision: ws.revision });
  });

  it("reports corrupted data instead of overwriting it, then quarantines on request", () => {
    const storage = memoryStorage({ [ACADEMIC_WORKSPACE_STORAGE_KEY]: "{broken" });
    const loaded = loadWorkspace(storage);
    assert.equal(loaded.status, "CORRUPTED");
    assert.equal(saveWorkspace(storage, sample(), 0).ok, false);
    assert.equal(storage.data.get(ACADEMIC_WORKSPACE_STORAGE_KEY), "{broken");

    const quarantine = quarantineCorruptedWorkspace(storage, new Date("2026-10-03T00:00:00.000Z"));
    assert.equal(quarantine.ok, true);
    if (!quarantine.ok) return;
    assert.equal(storage.data.get(quarantine.backupKey), "{broken");
    assert.equal(loadWorkspace(storage).status, "LOADED");
  });

  it("reports a failed write", () => {
    const storage: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    assert.deepEqual(saveWorkspace(storage, sample(), 0), { ok: false, reason: "WRITE_FAILED" });
  });
});
