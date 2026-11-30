// End-to-end check of ADR-0008 in headless Chrome. Starts its own production server
// (.next/standalone, run `npm run build` first) on a temporary SQLite database, so no project
// data is involved. Needs /usr/bin/sqlite3 and Chrome.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { openChrome, wait } from "./support/chrome.mjs";

async function startServer(port, env) {
  const server = spawn(process.execPath, ["server.js"], {
    cwd: path.resolve(".next/standalone"),
    env: { ...process.env, ...env, PORT: String(port), HOSTNAME: "127.0.0.1", NODE_ENV: "production" },
    stdio: "ignore",
  });
  const origin = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 200; attempt++) {
    try {
      if ((await fetch(origin + "/")).ok) return { origin, stop: async () => { server.kill("SIGTERM"); await once(server, "exit").catch(() => {}); } };
    } catch { /* not ready yet */ }
    await wait(100);
  }
  server.kill("SIGKILL");
  throw new Error("server did not start");
}

async function createYear(chrome, origin, label) {
  await chrome.send("Page.navigate", { url: origin + "/academic" }, chrome.sessionId);
  await chrome.waitFor("/academic");
  await chrome.waitForText("Mon cursus");
  await chrome.evaluate(`(() => {
    const form = [...document.querySelectorAll("form")].find((candidate) => candidate.matches("form:has(input[name=startsOn]):not(:has(select[name=yearId]))"));
    for (const [name, value] of Object.entries(${JSON.stringify({ label, startsOn: "2026-09-01", endsOn: "2027-08-31" })})) form.elements.namedItem(name).value = value;
    form.requestSubmit();
  })()`);
  await chrome.waitForText("Année créée.");
}

test("learner store: a change reaches SQLite and is restored in a fresh browser", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "elos-sync-e2e-"));
  const database = path.join(directory, "e2e.db");
  execFileSync(process.execPath, ["scripts/setup-local-db.mjs"], { env: { ...process.env, ELOS_LOCAL_DATABASE_PATH: database }, stdio: "ignore" });
  const server = await startServer(3101, { DATABASE_URL: `file:${database}` });
  const first = await openChrome();
  let second;
  try {
    // Before any write the database is empty for this document.
    assert.equal((await fetch(server.origin + "/api/learner-store/academic-workspace")).status, 404);

    await createYear(first, server.origin, "Année synchronisée");
    await first.waitForText("Enregistré dans la base locale (révision");
    const stored = await (await fetch(server.origin + "/api/learner-store/academic-workspace")).json();
    assert.equal(stored.document.years[0].label, "Année synchronisée");
    assert.equal(stored.document.schemaVersion, 3);
    assert.deepEqual(first.events.exceptions, []);
    assert.deepEqual(first.events.consoleErrors, []);

    // A fresh browser profile (empty localStorage) restores the database version.
    second = await openChrome();
    await second.send("Page.navigate", { url: server.origin + "/academic" }, second.sessionId);
    await second.waitFor("/academic");
    await second.waitForText("Année synchronisée");
    await second.waitForText("Enregistré dans la base locale (révision");
    const cached = JSON.parse(await second.evaluate(`localStorage.getItem("engineer-learning-os:academic-management:v1")`));
    assert.equal(cached.years[0].label, "Année synchronisée");
  } finally {
    await first.close();
    await second?.close();
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  }
});

test("learner store: without a database the app keeps working in browser-only mode", async () => {
  const server = await startServer(3102, { DATABASE_URL: "" });
  const chrome = await openChrome();
  try {
    assert.equal((await fetch(server.origin + "/api/learner-store/academic-workspace")).status, 503);
    await createYear(chrome, server.origin, "Année hors base");
    await chrome.waitForText("Base locale indisponible");
    const cached = JSON.parse(await chrome.evaluate(`localStorage.getItem("engineer-learning-os:academic-management:v1")`));
    assert.equal(cached.years[0].label, "Année hors base");
    const meta = JSON.parse(await chrome.evaluate(`localStorage.getItem("engineer-learning-os:academic-management:v1:sync")`));
    assert.deepEqual([meta.status, meta.dirty], ["OFFLINE", true], "kept pending for the next time the database answers");
    assert.deepEqual(chrome.events.exceptions, []);
    assert.deepEqual(chrome.events.consoleErrors, []);
  } finally {
    await chrome.close();
    await server.stop();
  }
});
