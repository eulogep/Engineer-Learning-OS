import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inMemoryLearnerDocuments } from "../../../src/modules/learner-store/index.ts";
import { LEARNER_DOCUMENTS, LOCAL_LEARNER_ID, readLearnerDocument, writeLearnerDocument } from "../../../src/main/learner-documents.ts";
import { markLocalWrite, readSyncMeta, syncAll, syncDocument, type SyncDeps } from "../../../src/main/learner-store-sync.ts";
import { createYear, emptyWorkspace } from "../../../src/modules/academic-management/core.ts";
import type { AcademicWorkspace, MutationResult } from "../../../src/modules/academic-management/types.ts";

const kind = LEARNER_DOCUMENTS.find((candidate) => candidate.key === "academic-workspace")!;

function ok(result: MutationResult): AcademicWorkspace {
  if (!result.ok) assert.fail(JSON.stringify(result.errors));
  return result.workspace;
}

const ctx = { newId: (() => { let n = 0; return () => `id-${++n}`; })(), now: () => new Date("2026-11-30T10:00:00.000Z") };
const withYear = (label: string) => ok(createYear(emptyWorkspace(), ctx, { label, startsOn: "2026-09-01", endsOn: "2027-08-31" }));

/** A browser (its localStorage) talking to an in-process server backed by one repository. */
function setup(repo = inMemoryLearnerDocuments()) {
  let online = true;
  const announced: string[] = [];
  const browser = () => {
    const data = new Map<string, string>();
    const deps: SyncDeps = {
      storage: { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) },
      now: () => new Date("2026-11-30T10:00:00.000Z"),
      announce: (event) => void announced.push(event),
      fetch: async (url, init) => {
        if (!online) throw new TypeError("Failed to fetch");
        const key = url.split("/").pop()!;
        const result = init?.method === "PUT" ? await writeLearnerDocument(repo, key, JSON.parse(String(init.body))) : await readLearnerDocument(repo, key);
        return { status: result.status, json: async () => result.body };
      },
    };
    return { data, deps };
  };
  return { repo, browser, announced, setOnline: (value: boolean) => void (online = value) };
}

describe("browser ↔ SQLite synchronisation", () => {
  it("imports the browser's existing data into an empty database", async () => {
    const { repo, browser } = setup();
    const a = browser();
    a.data.set(kind.storageKey, JSON.stringify(withYear("Année A")));
    assert.equal(await syncDocument(a.deps, kind), "SYNCED");
    assert.equal((await repo.get(LOCAL_LEARNER_ID, kind.key))?.revision, 1);
    assert.deepEqual(readSyncMeta(a.deps.storage, kind)?.serverRevision, 1);
  });

  it("restores the database version in a new browser", async () => {
    const { browser, announced } = setup();
    const a = browser();
    a.data.set(kind.storageKey, JSON.stringify(withYear("Année A")));
    await syncDocument(a.deps, kind);
    const b = browser();
    assert.equal(await syncDocument(b.deps, kind), "SYNCED");
    assert.equal(JSON.parse(b.data.get(kind.storageKey)!).years[0].label, "Année A");
    assert.ok(announced.includes("elos:learner-documents-changed"));
  });

  it("pushes local changes after a write", async () => {
    const { repo, browser } = setup();
    const a = browser();
    a.data.set(kind.storageKey, JSON.stringify(withYear("v1")));
    await syncDocument(a.deps, kind);
    a.data.set(kind.storageKey, JSON.stringify(withYear("v2")));
    markLocalWrite(a.deps.storage, kind);
    assert.equal(await syncDocument(a.deps, kind), "SYNCED");
    const stored = await repo.get(LOCAL_LEARNER_ID, kind.key);
    assert.equal(stored?.revision, 2);
    assert.equal(JSON.parse(stored!.payload).years[0].label, "v2");
  });

  it("keeps working offline and sends pending changes when the database answers again", async () => {
    const { repo, browser, setOnline } = setup();
    const a = browser();
    a.data.set(kind.storageKey, JSON.stringify(withYear("v1")));
    await syncDocument(a.deps, kind);
    setOnline(false);
    a.data.set(kind.storageKey, JSON.stringify(withYear("offline edit")));
    markLocalWrite(a.deps.storage, kind);
    assert.equal(await syncDocument(a.deps, kind), "OFFLINE");
    assert.equal(readSyncMeta(a.deps.storage, kind)?.dirty, true);
    setOnline(true);
    assert.equal(await syncDocument(a.deps, kind), "SYNCED");
    assert.equal(JSON.parse((await repo.get(LOCAL_LEARNER_ID, kind.key))!.payload).years[0].label, "offline edit");
  });

  it("on conflict keeps the database version and preserves the local copy", async () => {
    const { repo, browser } = setup();
    const a = browser();
    const b = browser();
    a.data.set(kind.storageKey, JSON.stringify(withYear("base")));
    await syncDocument(a.deps, kind);
    await syncDocument(b.deps, kind);
    // Both edit; B saves first.
    b.data.set(kind.storageKey, JSON.stringify(withYear("from B")));
    markLocalWrite(b.deps.storage, kind);
    await syncDocument(b.deps, kind);
    a.data.set(kind.storageKey, JSON.stringify(withYear("from A")));
    markLocalWrite(a.deps.storage, kind);
    assert.equal(await syncDocument(a.deps, kind), "CONFLICT_RESOLVED");
    const meta = readSyncMeta(a.deps.storage, kind)!;
    assert.equal(JSON.parse(a.data.get(kind.storageKey)!).years[0].label, "from B");
    assert.equal(JSON.parse(a.data.get(meta.conflictBackupKey!)!).years[0].label, "from A", "A's copy is kept");
    assert.equal(JSON.parse((await repo.get(LOCAL_LEARNER_ID, kind.key))!.payload).years[0].label, "from B");
  });

  it("reports a document the server rejects and keeps it pending, without data loss", async () => {
    const { repo, browser } = setup();
    const a = browser();
    a.data.set(kind.storageKey, JSON.stringify({ schemaVersion: 3, revision: 1, broken: true }));
    assert.equal(await syncDocument(a.deps, kind), "REJECTED");
    assert.equal(await repo.get(LOCAL_LEARNER_ID, kind.key), null);
    assert.ok(a.data.get(kind.storageKey)!.includes("broken"));
    assert.equal(readSyncMeta(a.deps.storage, kind)?.status, "REJECTED");
  });

  it("synchronises every registered document", async () => {
    const { browser } = setup();
    const a = browser();
    const outcomes = await syncAll(a.deps);
    assert.deepEqual(Object.keys(outcomes).sort(), ["academic-workspace", "chapter-mastery"]);
  });
});
