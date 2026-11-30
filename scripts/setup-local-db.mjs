import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { VOCABULARY } from "../src/modules/daily-english/vocabulary.ts";

/**
 * Local SQLite bootstrap and versioned, additive migrations (ADR-0008).
 *
 * - Applies the pending files of prisma/migrations-sql/ in order, each in its own
 *   transaction, and records them in _elos_schema_migrations.
 * - Before migrating an existing database, takes a consistent online backup (sqlite3
 *   `.backup`) and checks its integrity; if the backup fails, nothing is migrated.
 * - Never rewrites learner data: migrations only create what is missing and the vocabulary
 *   seed uses INSERT OR IGNORE.
 *
 * Environment: ELOS_LOCAL_DATABASE_PATH (default prisma/dev.db), ELOS_LOCAL_BACKUP_DIR
 * (default prisma/backups). Node >= 24 strips the types of the imported module natively.
 */

const SQLITE = "/usr/bin/sqlite3";
const MIGRATIONS_DIR = path.resolve("prisma/migrations-sql");
const databasePath = path.resolve(process.env.ELOS_LOCAL_DATABASE_PATH ?? "prisma/dev.db");
const backupDir = path.resolve(process.env.ELOS_LOCAL_BACKUP_DIR ?? "prisma/backups");

function sqlite(args, input) {
  return execFileSync(SQLITE, ["-bail", databasePath, ...args], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
}

function quote(value) {
  return "'" + String(value).replaceAll("'", "''") + "'";
}

mkdirSync(path.dirname(databasePath), { recursive: true });
const existed = existsSync(databasePath) && statSync(databasePath).size > 0;

sqlite([], `CREATE TABLE IF NOT EXISTS "_elos_schema_migrations" (
  "version" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "appliedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);`);

const applied = new Set(sqlite(['SELECT version FROM "_elos_schema_migrations";']).split("\n").map((line) => line.trim()).filter(Boolean));
const migrations = readdirSync(MIGRATIONS_DIR)
  .filter((file) => /^\d{4}_[a-z0-9_]+\.sql$/.test(file))
  .sort()
  .map((file) => ({ version: file.slice(0, 4), name: file.slice(5, -4), file }));
const pending = migrations.filter((migration) => !applied.has(migration.version));

if (existed && pending.length > 0) {
  mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDir, `${path.basename(databasePath, ".db")}-${stamp}-before-${pending[0].version}.db`);
  sqlite([`.backup ${quote(backupPath)}`]);
  const integrity = execFileSync(SQLITE, [backupPath, "PRAGMA integrity_check;"], { encoding: "utf8" }).trim();
  if (integrity !== "ok") {
    console.error(`Backup integrity check failed (${integrity}); no migration applied. Backup: ${backupPath}`);
    process.exit(1);
  }
  console.log("Backup before migration: " + path.relative(process.cwd(), backupPath));
}

for (const migration of pending) {
  const body = readFileSync(path.join(MIGRATIONS_DIR, migration.file), "utf8");
  sqlite([], `PRAGMA foreign_keys=ON;
BEGIN IMMEDIATE;
${body}
INSERT INTO "_elos_schema_migrations" ("version", "name") VALUES (${quote(migration.version)}, ${quote(migration.name)});
COMMIT;
`);
  console.log(`Applied migration ${migration.version} ${migration.name}`);
}

// Single source of truth shared with prisma/seed.ts and the browser-only mode.
const seed = VOCABULARY.map((entry) =>
  `INSERT OR IGNORE INTO "Word" ("id", "word", "translation", "category", "status")
VALUES (${quote("seed-" + entry.word.toLowerCase().replace(/\s+/g, "-"))}, ${quote(entry.word)}, ${quote(entry.translation)}, ${quote(entry.category)}, 'nouveau');`,
).join("\n");
sqlite([], `BEGIN IMMEDIATE;\n${seed}\nCOMMIT;\n`);

console.log(
  `Local database ready at ${path.relative(process.cwd(), databasePath)} (${migrations.length} migrations, ${pending.length} applied now).`,
);
