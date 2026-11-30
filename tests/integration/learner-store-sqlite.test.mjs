// Real SQLite + Prisma checks for ADR-0008 (needs /usr/bin/sqlite3 and a generated Prisma
// client). Everything runs in a temporary directory; no project database is touched.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import { prismaLearnerDocuments } from "../../src/main/prisma-learner-store.ts";

const SQLITE = "/usr/bin/sqlite3";
const sql = (database, statement) => execFileSync(SQLITE, [database, statement], { encoding: "utf8" }).trim();
const setup = (database, backups) =>
  execFileSync(process.execPath, ["scripts/setup-local-db.mjs"], {
    env: { ...process.env, ELOS_LOCAL_DATABASE_PATH: database, ELOS_LOCAL_BACKUP_DIR: backups },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

test("migrating a pre-migration database backs it up first and preserves learner data", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "elos-migrate-"));
  const database = path.join(directory, "dev.db");
  const backups = path.join(directory, "backups");
  try {
    // A database created by the former bootstrap: baseline tables, no tracking table.
    execFileSync(SQLITE, [database], { input: readFileSync("prisma/migrations-sql/0001_baseline.sql", "utf8") });
    sql(database, "INSERT INTO Word (id,word,translation,category,status) VALUES ('learner-row','synthétique','privé','test','actif');");

    const output = setup(database, backups);
    assert.match(output, /Backup before migration/);
    const files = readdirSync(backups);
    assert.equal(files.length, 1);
    assert.match(files[0], /before-0001\.db$/);
    assert.equal(sql(path.join(backups, files[0]), "PRAGMA integrity_check;"), "ok");
    assert.equal(sql(path.join(backups, files[0]), "SELECT word FROM Word WHERE id='learner-row';"), "synthétique", "the backup holds the old data");

    assert.equal(sql(database, "SELECT group_concat(version, ',') FROM (SELECT version FROM _elos_schema_migrations ORDER BY version);"), "0001,0002");
    assert.equal(sql(database, "SELECT translation FROM Word WHERE id='learner-row';"), "privé", "learner data preserved");
    assert.equal(sql(database, "SELECT COUNT(*) FROM sqlite_master WHERE name IN ('LearnerDocument','LearnerDocumentRevision');"), "2");

    // Idempotent: nothing pending, no new backup.
    assert.match(setup(database, backups), /0 applied now/);
    assert.equal(readdirSync(backups).length, 1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("the SQL migrations match the Prisma schema", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "elos-drift-"));
  const database = path.join(directory, "dev.db");
  try {
    setup(database, path.join(directory, "backups"));
    assert.equal(existsSync(path.join(directory, "backups")), false, "a new database needs no backup");
    const diff = execFileSync("npx", ["prisma", "migrate", "diff", "--from-url", `file:${database}`, "--to-schema-datamodel", "prisma/schema.prisma", "--script"], {
      encoding: "utf8",
      env: { ...process.env, DATABASE_URL: `file:${database}` },
    });
    const statements = diff.split("\n").filter((line) => line.trim() && !line.startsWith("--") && !line.startsWith("PRAGMA"));
    // Only the migration tracking table is unknown to Prisma.
    assert.deepEqual(statements, ['DROP TABLE "_elos_schema_migrations";']);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("Prisma adapter: revisions, conflicts and history retention on SQLite", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "elos-prisma-"));
  const database = path.join(directory, "dev.db");
  setup(database, path.join(directory, "backups"));
  const db = new PrismaClient({ datasourceUrl: `file:${database}` });
  try {
    const repo = prismaLearnerDocuments(db);
    assert.equal(await repo.get("local", "academic-workspace"), null);
    const first = await repo.put("local", "academic-workspace", { expectedRevision: 0, schemaVersion: 3, payload: '{"v":1}' });
    assert.equal(first.status, "WRITTEN");
    assert.equal(first.document.revision, 1);

    const stale = await repo.put("local", "academic-workspace", { expectedRevision: 0, schemaVersion: 3, payload: '{"v":"stale"}' });
    assert.equal(stale.status, "CONFLICT");
    assert.equal(stale.current.revision, 1);
    assert.equal((await repo.get("local", "academic-workspace")).payload, '{"v":1}', "a conflict writes nothing");

    for (let revision = 1; revision <= 54; revision++) {
      const result = await repo.put("local", "academic-workspace", { expectedRevision: revision, schemaVersion: 3, payload: `{"v":${revision + 1}}` });
      assert.equal(result.status, "WRITTEN");
    }
    const latest = await repo.get("local", "academic-workspace");
    assert.equal(latest.revision, 55);
    const history = await repo.history("local", "academic-workspace");
    assert.equal(history.length, 50, "only the 50 latest revisions are kept");
    assert.equal(history[0].revision, 55);
    assert.equal(history.at(-1).revision, 6);

    // Two concurrent first writes on a new key: exactly one wins.
    const [a, b] = await Promise.all([
      repo.put("local", "chapter-mastery", { expectedRevision: 0, schemaVersion: 2, payload: '{"who":"a"}' }),
      repo.put("local", "chapter-mastery", { expectedRevision: 0, schemaVersion: 2, payload: '{"who":"b"}' }),
    ]);
    assert.deepEqual([a.status, b.status].sort(), ["CONFLICT", "WRITTEN"]);
  } finally {
    await db.$disconnect();
    await rm(directory, { recursive: true, force: true });
  }
});
