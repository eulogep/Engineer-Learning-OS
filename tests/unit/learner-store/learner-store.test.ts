import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inMemoryLearnerDocuments, planSync, revisionsToPrune, samePayload, type SyncMeta } from "../../../src/modules/learner-store/index.ts";
import { LOCAL_LEARNER_ID, readLearnerDocument, unavailable, writeLearnerDocument } from "../../../src/main/learner-documents.ts";
import { createSemester, createYear, emptyWorkspace } from "../../../src/modules/academic-management/core.ts";
import type { AcademicWorkspace, MutationResult } from "../../../src/modules/academic-management/types.ts";
import { emptyStore } from "../../../src/modules/chapter-mastery/core.ts";

function ok(result: MutationResult): AcademicWorkspace {
  if (!result.ok) assert.fail(JSON.stringify(result.errors));
  return result.workspace;
}

/** Synthetic workspace. */
function workspace(): AcademicWorkspace {
  let next = 0;
  const ctx = { newId: () => `id-${++next}`, now: () => new Date("2026-11-30T10:00:00.000Z") };
  const ws = ok(createYear(emptyWorkspace(), ctx, { label: "Année test", startsOn: "2026-09-01", endsOn: "2027-08-31" }));
  return ok(createSemester(ws, ctx, { yearId: ws.years[0].id, label: "S1", startsOn: "2026-09-01", endsOn: "2027-01-31" }));
}

describe("planSync", () => {
  const synced = (serverRevision: number, dirty = false): SyncMeta => ({ serverRevision, dirty });
  const present = (revision: number, payload = '{"a":1}') => ({ status: "PRESENT" as const, revision, payload });

  it("goes offline when the database is unavailable", () => {
    assert.deepEqual(planSync(synced(1, true), "{}", { status: "UNAVAILABLE" }), { type: "OFFLINE" });
  });

  it("pushes the browser's data as the first revision of an empty database", () => {
    assert.deepEqual(planSync(null, '{"a":1}', { status: "EMPTY" }), { type: "PUSH", expectedRevision: 0 });
    assert.deepEqual(planSync(null, null, { status: "EMPTY" }), { type: "NOOP" });
  });

  it("pulls into an empty browser and on a newer server revision", () => {
    assert.equal(planSync(null, null, present(3)).type, "PULL");
    assert.deepEqual(planSync(synced(2), '{"a":1}', present(3, '{"a":2}')), { type: "PULL", revision: 3, payload: '{"a":2}' });
    assert.deepEqual(planSync(synced(3), '{"a":1}', present(3)), { type: "NOOP" });
  });

  it("pushes pending changes only when nobody wrote since the last sync", () => {
    assert.deepEqual(planSync(synced(3, true), '{"a":9}', present(3)), { type: "PUSH", expectedRevision: 3 });
    assert.equal(planSync(synced(3, true), '{"a":9}', present(4)).type, "CONFLICT_KEEP_SERVER");
  });

  it("never lets an unsynchronised browser overwrite existing server data", () => {
    assert.equal(planSync(null, '{"a":9}', present(4)).type, "CONFLICT_KEEP_SERVER");
    assert.equal(planSync({ serverRevision: null, dirty: true }, '{"a":9}', present(4)).type, "CONFLICT_KEEP_SERVER");
    assert.equal(planSync(null, '{ "a": 1 }', present(4, '{"a":1}')).type, "PULL", "identical content is not a conflict");
  });

  it("compares JSON content regardless of key order and whitespace", () => {
    assert.equal(samePayload('{"a":1,"b":[1,{"c":2,"d":3}]}', '{ "b": [1, {"d":3,"c":2}], "a": 1 }'), true);
    assert.equal(samePayload('{"a":1}', '{"a":2}'), false);
  });

  it("keeps only the latest revisions in history", () => {
    assert.deepEqual(revisionsToPrune([1, 2, 3, 4, 5], 3), [2, 1]);
    assert.deepEqual(revisionsToPrune([1, 2], 3), []);
  });
});

describe("in-memory repository contract", () => {
  it("creates at revision 1, refuses stale writes and keeps history", async () => {
    const repo = inMemoryLearnerDocuments(() => new Date("2026-11-30T10:00:00.000Z"));
    assert.equal((await repo.put("local", "k", { expectedRevision: 1, schemaVersion: 1, payload: "{}" })).status, "CONFLICT");
    const first = await repo.put("local", "k", { expectedRevision: 0, schemaVersion: 1, payload: '{"v":1}' });
    assert.equal(first.status === "WRITTEN" && first.document.revision, 1);
    const stale = await repo.put("local", "k", { expectedRevision: 0, schemaVersion: 1, payload: '{"v":2}' });
    assert.equal(stale.status, "CONFLICT");
    assert.equal(stale.status === "CONFLICT" && stale.current?.revision, 1);
    await repo.put("local", "k", { expectedRevision: 1, schemaVersion: 1, payload: '{"v":2}' });
    assert.deepEqual((await repo.history("local", "k")).map((entry) => entry.revision), [2, 1]);
    assert.equal(await repo.get("other-learner", "k"), null);
  });
});

describe("learner document use cases", () => {
  it("returns 404 EMPTY, then the stored document after a write", async () => {
    const repo = inMemoryLearnerDocuments();
    assert.deepEqual((await readLearnerDocument(repo, "academic-workspace")).body.code, "EMPTY");
    const written = await writeLearnerDocument(repo, "academic-workspace", { expectedRevision: 0, document: workspace() });
    assert.equal(written.status, 200);
    assert.equal(written.body.revision, 1);
    const read = await readLearnerDocument(repo, "academic-workspace");
    assert.equal(read.status, 200);
    assert.deepEqual(read.body.document, workspace());
  });

  it("validates on the server with the browser's rules", async () => {
    const repo = inMemoryLearnerDocuments();
    assert.equal((await writeLearnerDocument(repo, "nope", { expectedRevision: 0, document: {} })).status, 404);
    assert.equal((await writeLearnerDocument(repo, "academic-workspace", [])).status, 400);
    assert.equal((await writeLearnerDocument(repo, "academic-workspace", { expectedRevision: -1, document: workspace() })).status, 400);
    const tampered = { ...workspace(), semesters: [{ ...workspace().semesters[0], yearId: "ghost" }] };
    const rejected = await writeLearnerDocument(repo, "academic-workspace", { expectedRevision: 0, document: tampered });
    assert.equal(rejected.status, 422);
    assert.equal(await repo.get(LOCAL_LEARNER_ID, "academic-workspace"), null, "nothing stored on rejection");
    assert.equal((await writeLearnerDocument(repo, "chapter-mastery", { expectedRevision: 0, document: emptyStore() })).status, 200);
  });

  it("normalises older schema versions before storing them", async () => {
    const repo = inMemoryLearnerDocuments();
    const { documentLinks: _links, ...rest } = workspace();
    const v1 = { ...rest, schemaVersion: 1 };
    const written = await writeLearnerDocument(repo, "academic-workspace", { expectedRevision: 0, document: v1 });
    assert.equal(written.status, 200);
    const stored = await repo.get(LOCAL_LEARNER_ID, "academic-workspace");
    const payload = JSON.parse(stored?.payload ?? "{}");
    assert.equal(payload.schemaVersion, 3);
    assert.deepEqual(payload.documentLinks, []);
    assert.equal(stored?.schemaVersion, 3);
  });

  it("returns 409 with the current version on a stale write", async () => {
    const repo = inMemoryLearnerDocuments();
    await writeLearnerDocument(repo, "academic-workspace", { expectedRevision: 0, document: workspace() });
    const conflict = await writeLearnerDocument(repo, "academic-workspace", { expectedRevision: 0, document: emptyWorkspace() });
    assert.equal(conflict.status, 409);
    assert.equal((conflict.body.current as { revision: number }).revision, 1);
  });

  it("maps infrastructure failures to 503, with a hint when tables are missing", () => {
    assert.equal(unavailable(new Error("no database")).status, 503);
    assert.equal(unavailable({ code: "P2021" }).body.code, "DATABASE_NOT_INITIALIZED");
  });
});
