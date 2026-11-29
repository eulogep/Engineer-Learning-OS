import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";

const ORIGIN = process.env.ELOS_ROUTE_TEST_ORIGIN ?? "http://127.0.0.1:3100";
const CHROME = process.env.ELOS_TEST_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ROUTES = [
  "/", "/academic", "/academic/practice", "/daily-english", "/data", "/evidence", "/learn", "/learn/deep-mastery-csv",
  "/learn/excel-csv-foundations-level-1", "/learn/excel-csv-foundations-level-1/held-out",
  "/learn/professional-scenarios/industrial-data-anomaly-report",
  "/learn/runtime-demo", "/learn/technical-english", "/learn/visual-lab", "/notebooklm",
  "/progress", "/review", "/semester", "/sources", "/subjects", "/subjects/networking",
  "/subjects/networking/sources/ch01-introduction-inf3050",
];

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function openChrome() {
  const temp = await mkdtemp(path.join(tmpdir(), "elos-v1-routes-"));
  const browser = spawn(CHROME, [
    "--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + path.join(temp, "profile"),
    "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-sync",
    "--disable-extensions", "--disable-default-apps", "--disable-component-update",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1", "about:blank",
  ], { stdio: "ignore" });
  let launchError;
  browser.on("error", (error) => { launchError = error; });
  let endpoint;
  // Up to 30 s: CI runners start several Chrome instances in parallel.
  for (let attempt = 0; attempt < 600; attempt++) {
    if (launchError) throw launchError;
    try {
      const [port, route] = (await readFile(path.join(temp, "profile/DevToolsActivePort"), "utf8")).trim().split("\n");
      endpoint = "ws://127.0.0.1:" + port + route;
      break;
    } catch {
      await wait(50);
    }
  }
  if (!endpoint) throw new Error("Fresh headless Chrome did not start within thirty seconds.");
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let sequence = 0;
  const pending = new Map();
  const events = { exceptions: [], consoleErrors: [], requests: [] };
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(String(data));
    if (message.method === "Runtime.exceptionThrown") events.exceptions.push(message.params.exceptionDetails);
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
      events.consoleErrors.push(message.params.args.map((argument) => argument.value ?? argument.description).join(" "));
    }
    if (message.method === "Network.requestWillBeSent") events.requests.push(message.params.request.url);
    const item = pending.get(message.id);
    if (!item) return;
    pending.delete(message.id);
    clearTimeout(item.timeout);
    if (message.error) item.reject(new Error(message.error.message));
    else item.resolve(message.result);
  });
  function send(method, params = {}, sessionId) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error("CDP timeout: " + method));
      }, 60_000);
      pending.set(id, { resolve, reject, timeout });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Runtime.enable", {}, sessionId);
  await send("Page.enable", {}, sessionId);
  await send("Network.enable", {}, sessionId);
  async function evaluate(expression) {
    const response = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    return response.result.value;
  }
  async function waitFor(pathname) {
    for (let attempt = 0; attempt < 400; attempt++) {
      try {
        const ready = await evaluate("document.readyState === 'complete' && location.pathname === " + JSON.stringify(pathname));
        if (ready) { await wait(250); return; }
      } catch { /* Navigation context changed. */ }
      await wait(25);
    }
    throw new Error("Route did not become ready: " + pathname);
  }
  async function waitForText(text) {
    for (let attempt = 0; attempt < 400; attempt++) {
      try {
        if (await evaluate("document.body?.innerText.includes(" + JSON.stringify(text) + ")")) return;
      } catch { /* Rendering context changed. */ }
      await wait(25);
    }
    throw new Error("Page did not render expected text: " + text);
  }
  async function close() {
    socket.close();
    if (browser.exitCode === null) {
      const stopped = once(browser, "exit").catch(() => {});
      browser.kill("SIGTERM");
      await Promise.race([stopped, wait(3_000)]);
      if (browser.exitCode === null && browser.signalCode === null) {
        browser.kill("SIGKILL");
        await stopped;
      }
    }
    await rm(temp, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
  return { browser, events, evaluate, send, sessionId, waitFor, waitForText, close };
}

test("all V1 routes render accessibly with external network disabled and cached history survives offline", async () => {
  const chrome = await openChrome();
  try {
    for (const route of ROUTES) {
      chrome.events.exceptions.length = 0;
      chrome.events.consoleErrors.length = 0;
      chrome.events.requests.length = 0;
      const navigation = await chrome.send("Page.navigate", { url: ORIGIN + route }, chrome.sessionId);
      assert.equal(navigation.errorText, undefined, route + " navigation failed");
      await chrome.waitFor(route);
      const snapshot = JSON.parse(await chrome.evaluate(`JSON.stringify({
        pathname: location.pathname,
        title: document.title,
        textLength: document.body?.innerText.trim().length ?? 0,
        lang: document.documentElement.lang,
        main: Boolean(document.querySelector("main#main-content")),
        overlay: Boolean(document.querySelector("[data-nextjs-dialog], .nextjs-container-errors-header")),
        duplicateIds: [...document.querySelectorAll("[id]")].map(node => node.id)
          .filter((id, index, values) => id && values.indexOf(id) !== index),
        unlabeled: [...document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea")]
          .filter(node => {
            const labelledBy = node.getAttribute("aria-labelledby");
            const labels = "labels" in node ? [...node.labels].map(label => label.textContent).join(" ") : "";
            return !(node.getAttribute("aria-label") || node.getAttribute("title") || node.textContent?.trim()
              || labels.trim() || (labelledBy && document.getElementById(labelledBy)?.textContent?.trim()));
          }).map(node => node.tagName + ":" + (node.getAttribute("href") ?? node.getAttribute("type") ?? "")),
        imagesWithoutAlt: [...document.querySelectorAll("img")].filter(image => !image.hasAttribute("alt")).length,
      })`));
      assert.equal(snapshot.pathname, route);
      assert.ok(snapshot.title.includes("Engineer Learning OS"), route + " title");
      assert.ok(snapshot.textLength > 100, route + " meaningful content");
      assert.equal(snapshot.lang, "fr");
      assert.equal(snapshot.main, true);
      assert.equal(snapshot.overlay, false);
      assert.deepEqual(snapshot.duplicateIds, []);
      assert.deepEqual(snapshot.unlabeled, [], route + " unlabeled controls");
      assert.equal(snapshot.imagesWithoutAlt, 0);
      assert.deepEqual(chrome.events.exceptions, [], route + " runtime exceptions");
      assert.deepEqual(chrome.events.consoleErrors, [], route + " console errors");
      const external = chrome.events.requests.filter((url) => {
        try { return new URL(url).origin !== ORIGIN && !url.startsWith("data:") && !url.startsWith("blob:"); }
        catch { return true; }
      });
      assert.deepEqual(external, [], route + " external requests");
    }

    await chrome.send("Page.navigate", { url: ORIGIN + "/data" }, chrome.sessionId);
    await chrome.waitFor("/data");
    await chrome.waitForText("Historique opérationnel");
    await chrome.evaluate(`(() => {
      const now = Date.now();
      const base = { version: 1, component: "LOCAL_STORE", severity: "INFO", durationMs: 8, deviceId: null, queueDepth: 2, backupStatus: null, jobState: null, latencyMs: null, route: "/data" };
      const recent = { ...base, code: "SYNTHETIC_BROWSER_CHECK", timestamp: now, correlationId: "00000000-0000-7000-8000-000000000031" };
      const expired = { ...base, code: "EXPIRED_BROWSER_CHECK", timestamp: now - 91 * 24 * 60 * 60 * 1000, correlationId: "00000000-0000-7000-8000-000000000032" };
      const contaminated = { ...base, code: "CONTAMINATED_BROWSER_CHECK", timestamp: now, correlationId: "00000000-0000-7000-8000-000000000033", answer: "private learner answer" };
      localStorage.setItem("engineer-learning-os:operational-telemetry:v1", JSON.stringify([expired, contaminated, recent]));
      location.reload();
    })()`);
    await chrome.waitFor("/data");
    await chrome.waitForText("SYNTHETIC BROWSER CHECK");
    const operationalHistory = JSON.parse(await chrome.evaluate(`localStorage.getItem("engineer-learning-os:operational-telemetry:v1")`));
    assert.ok(operationalHistory.some((item) => item.code === "SYNTHETIC_BROWSER_CHECK"));
    assert.equal(operationalHistory.some((item) => item.code === "EXPIRED_BROWSER_CHECK"), false);
    assert.equal(JSON.stringify(operationalHistory).includes("private learner answer"), false);
    assert.ok(operationalHistory.every((item) => Object.keys(item).every((key) => [
      "version", "code", "component", "severity", "timestamp", "durationMs", "deviceId", "queueDepth",
      "backupStatus", "jobState", "correlationId", "latencyMs", "route",
    ].includes(key))));

    const assessmentApi = JSON.parse(await chrome.evaluate(`(async () => {
      const submit = async (body) => {
        const response = await fetch("/api/assessment/excel-held-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        return { status: response.status, body: await response.json() };
      };
      return JSON.stringify(await Promise.all([
        submit({ delimiter: "comma", anomalyId: "HX-201", explanation: "I inspect the preview and verify each field appears in a separate column." }),
        submit({ delimiter: "semicolon", anomalyId: "HX-206", explanation: "I inspect the preview and verify each field appears in a separate column." }),
        submit({}),
      ]));
    })()`));
    assert.equal(assessmentApi[0].status, 200); assert.equal(assessmentApi[0].body.passed, false);
    assert.equal(assessmentApi[1].status, 200); assert.equal(assessmentApi[1].body.passed, true);
    assert.equal(assessmentApi[2].status, 400); assert.equal(assessmentApi[2].body.error, "INVALID_INPUT");

    await chrome.send("Page.navigate", { url: ORIGIN + "/learn/excel-csv-foundations-level-1/held-out" }, chrome.sessionId);
    await chrome.waitFor("/learn/excel-csv-foundations-level-1/held-out");
    await chrome.evaluate(`localStorage.removeItem("engineer-learning-os:excel-held-out:v1"); localStorage.removeItem("engineer-learning-os:learning-records:v1"); location.reload()`);
    await chrome.waitFor("/learn/excel-csv-foundations-level-1/held-out");
    await chrome.waitForText("Commencer sans aide");
    await chrome.evaluate(`[...document.querySelectorAll("button")].find(node => node.textContent.includes("Commencer sans aide")).click()`);
    await chrome.waitForText("Ton diagnostic");
    await chrome.evaluate(`(() => {
      const set = (selector, value, eventName = "input") => {
        const node = document.querySelector(selector);
        const prototype = node instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, "value").set.call(node, value);
        node.dispatchEvent(new Event(eventName, { bubbles: true }));
      };
      set("#held-out-delimiter", "semicolon", "change");
      set("#held-out-anomaly", "HX-206");
      const area = document.querySelector("#held-out-explanation");
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(area, "I inspect the preview and verify each field appears in a separate column.");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    })()`);
    await chrome.evaluate(`[...document.querySelectorAll("button")].find(node => node.textContent.trim() === "Pause").click()`);
    await chrome.waitForText("Épreuve en pause");
    await chrome.send("Page.reload", {}, chrome.sessionId);
    await chrome.waitFor("/learn/excel-csv-foundations-level-1/held-out");
    await chrome.waitForText("Épreuve en pause");
    await chrome.evaluate(`[...document.querySelectorAll("button")].find(node => node.textContent.includes("Reprendre exactement ici")).click()`);
    await chrome.waitForText("Ton diagnostic");
    assert.deepEqual(JSON.parse(await chrome.evaluate(`JSON.stringify({ delimiter: document.querySelector("#held-out-delimiter").value, anomalyId: document.querySelector("#held-out-anomaly").value, explanation: document.querySelector("#held-out-explanation").value })`)), {
      delimiter: "semicolon", anomalyId: "HX-206", explanation: "I inspect the preview and verify each field appears in a separate column.",
    });
    await chrome.evaluate(`[...document.querySelectorAll("button")].find(node => node.textContent.includes("Soumettre l’épreuve")).click()`);
    await chrome.waitForText("Transfert autonome démontré");
    const heldOutEvidence = JSON.parse(await chrome.evaluate(`localStorage.getItem("engineer-learning-os:learning-records:v1")`));
    assert.ok(heldOutEvidence.state.evidence.some((item) => item.missionId === "excel-csv-held-out-transfer-v1" && item.evaluationResult.outcome === "SUCCESSFUL_TRANSFER"));

    await chrome.send("Page.navigate", { url: ORIGIN + "/" }, chrome.sessionId);
    await chrome.waitFor("/");
    await chrome.evaluate(`document.querySelector('a[href="/data"]').click()`);
    await chrome.waitFor("/data");
    await chrome.send("Network.emulateNetworkConditions", {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    }, chrome.sessionId);
    await chrome.evaluate("history.back()");
    await chrome.waitFor("/");
    assert.ok((await chrome.evaluate("document.body.innerText.trim().length")) > 100);
    await chrome.evaluate("history.forward()");
    await chrome.waitFor("/data");
    assert.ok((await chrome.evaluate("document.body.innerText.includes('Sauvegarde et état du système')")));
    assert.equal(await chrome.evaluate(`Boolean(document.querySelector("[data-nextjs-dialog]"))`), false);
  } finally {
    await chrome.close();
  }
});

test("academic workspace: create a subject, link a Studio document, open it in the Studio", async () => {
  const chrome = await openChrome();
  const passage = "Un VLAN synthétique isole des machines de test sur un même commutateur virtuel.";
  try {
    await chrome.send("Page.navigate", { url: ORIGIN + "/academic" }, chrome.sessionId);
    await chrome.waitFor("/academic");
    await chrome.waitForText("Mon cursus");

    // Uncontrolled forms: fill named fields, then submit like a user would.
    const fill = (selector, values) => chrome.evaluate(`(() => {
      const form = [...document.querySelectorAll("form")].find((candidate) => candidate.matches(${JSON.stringify(selector)}));
      if (!form) throw new Error("form not found: " + ${JSON.stringify(selector)});
      for (const [name, value] of Object.entries(${JSON.stringify(values)})) form.elements.namedItem(name).value = value;
      form.requestSubmit();
    })()`);
    await fill("form:has(input[name=startsOn]):not(:has(select[name=yearId]))", { label: "Année E2E", startsOn: "2026-09-01", endsOn: "2027-08-31" });
    await chrome.waitForText("Année créée.");
    await fill("form:has(select[name=yearId])", { label: "Semestre E2E", startsOn: "2026-09-01", endsOn: "2027-01-31" });
    await chrome.waitForText("Semestre créé.");
    await fill("form:has(input[name=code])", { title: "Réseaux E2E", coefficient: "2" });
    await chrome.waitForText("Matière créée.");

    // Synthetic document in the Studio library (same IndexedDB schema as browser-library.ts).
    await chrome.evaluate(`new Promise((resolve, reject) => {
      const request = indexedDB.open("engineer-learning-os-studio", 3);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("documents")) request.result.createObjectStore("documents", { keyPath: "id" });
        if (!request.result.objectStoreNames.contains("originals")) request.result.createObjectStore("originals");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction("documents", "readwrite");
        transaction.objectStore("documents").put({
          id: "e2e-doc-1", title: "Support synthétique E2E", subjectId: "perso-reseaux-e2e", subjectLabel: "Réseaux E2E",
          chapter: "VLAN", docType: "COURS", version: 1, synthetic: true, classification: "PERSONAL", unit: "page",
          importedAt: "2026-11-29T10:00:00.000Z",
          pages: [{ pageNumber: 1, passages: [{ id: "p1", text: ${JSON.stringify(passage)} }] }],
        });
        transaction.oncomplete = () => { db.close(); resolve(true); };
        transaction.onerror = () => reject(transaction.error);
      };
    })`);

    await chrome.evaluate("location.reload()");
    await chrome.waitFor("/academic");
    await chrome.waitForText("Réseaux E2E");
    await chrome.evaluate(`document.querySelectorAll("details").forEach((details) => { details.open = true; })`);
    await chrome.waitForText("Rattacher « Support synthétique E2E »");
    await chrome.evaluate(`[...document.querySelectorAll("button")].find((button) => button.textContent.includes("Rattacher « Support synthétique E2E »")).click()`);
    await chrome.waitForText("« Support synthétique E2E » rattaché.");

    const stored = JSON.parse(await chrome.evaluate(`localStorage.getItem("engineer-learning-os:academic-management:v1")`));
    assert.equal(stored.schemaVersion, 3);
    assert.deepEqual(stored.documentLinks.map((link) => [link.documentId, link.documentTitle, link.chapterId]), [["e2e-doc-1", "Support synthétique E2E", null]]);
    // The document itself is never copied into the academic workspace.
    assert.equal(JSON.stringify(stored).includes(passage), false);

    // MASTER PROMPT §27: no horizontal overflow on phone and tablet widths, subject expanded.
    for (const width of [320, 375, 390, 430, 768]) {
      await chrome.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 2, mobile: width < 768 }, chrome.sessionId);
      await new Promise((resolve) => setTimeout(resolve, 150));
      const overflow = await chrome.evaluate("document.documentElement.scrollWidth - window.innerWidth");
      assert.ok(overflow <= 0, `/academic overflows by ${overflow}px at ${width}px`);
    }
    await chrome.send("Emulation.clearDeviceMetricsOverride", {}, chrome.sessionId);

    const href = await chrome.evaluate(`document.querySelector('a[href^="/studio?doc="]')?.getAttribute("href")`);
    assert.equal(href, "/studio?doc=e2e-doc-1");
    chrome.events.exceptions.length = 0;
    chrome.events.consoleErrors.length = 0;
    await chrome.evaluate(`document.querySelector('a[href="/studio?doc=e2e-doc-1"]').click()`);
    await chrome.waitFor("/studio");
    await chrome.waitForText(passage);
    assert.deepEqual(chrome.events.exceptions, [], "studio runtime exceptions");
    assert.deepEqual(chrome.events.consoleErrors, [], "studio console errors");

    // Negative control: without ?doc= the Studio opens its default document, not ours.
    await chrome.send("Page.navigate", { url: ORIGIN + "/studio" }, chrome.sessionId);
    await chrome.waitFor("/studio");
    await chrome.waitForText("Support synthétique E2E"); // listed in the library once loaded
    assert.equal(await chrome.evaluate(`document.body.innerText.includes(${JSON.stringify(passage)})`), false);
  } finally {
    await chrome.close();
  }
});

test("chapter practice: notions + linked documents → cited quiz → evidence → mastery estimate", async () => {
  const { SYNTHETIC_DOCUMENTS } = await import("../../src/modules/learning-studio/fixtures.ts");
  const chrome = await openChrome();
  const readJson = async (key) => JSON.parse(await chrome.evaluate(`localStorage.getItem(${JSON.stringify(key)})`));
  const click = (text, selector = "button,a") => chrome.evaluate(`(() => {
    const element = [...document.querySelectorAll(${JSON.stringify(selector)})].find((candidate) => candidate.textContent.trim().includes(${JSON.stringify(text)}));
    if (!element) throw new Error("not found: " + ${JSON.stringify(text)});
    element.click();
  })()`);
  const fill = (selector, values) => chrome.evaluate(`(() => {
    const form = [...document.querySelectorAll("form")].find((candidate) => candidate.matches(${JSON.stringify(selector)}));
    if (!form) throw new Error("form not found: " + ${JSON.stringify(selector)});
    for (const [name, value] of Object.entries(${JSON.stringify(values)})) form.elements.namedItem(name).value = value;
    form.requestSubmit();
  })()`);
  try {
    // Seed the Studio library with the synthetic course documents (as personal imports).
    await chrome.send("Page.navigate", { url: ORIGIN + "/academic" }, chrome.sessionId);
    await chrome.waitFor("/academic");
    const documents = SYNTHETIC_DOCUMENTS.map((document) => ({ ...document, id: `e2e-${document.id}`, classification: "PERSONAL", importedAt: "2026-11-29T10:00:00.000Z" }));
    await chrome.evaluate(`new Promise((resolve, reject) => {
      const request = indexedDB.open("engineer-learning-os-studio", 3);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("documents")) request.result.createObjectStore("documents", { keyPath: "id" });
        if (!request.result.objectStoreNames.contains("originals")) request.result.createObjectStore("originals");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction("documents", "readwrite");
        for (const document of ${JSON.stringify(documents)}) transaction.objectStore("documents").put(document);
        transaction.oncomplete = () => { db.close(); resolve(true); };
        transaction.onerror = () => reject(transaction.error);
      };
    })`);
    await chrome.evaluate("location.reload()");
    await chrome.waitFor("/academic");
    await chrome.waitForText("Mon cursus");

    await fill("form:has(input[name=startsOn]):not(:has(select[name=yearId]))", { label: "Année E2E", startsOn: "2026-09-01", endsOn: "2027-08-31" });
    await chrome.waitForText("Année créée.");
    await fill("form:has(select[name=yearId])", { label: "Semestre E2E", startsOn: "2026-09-01", endsOn: "2027-01-31" });
    await chrome.waitForText("Semestre créé.");
    await fill("form:has(input[name=code])", { title: "Réseaux", coefficient: "2" });
    await chrome.waitForText("Matière créée.");
    await chrome.evaluate(`document.querySelectorAll("details").forEach((details) => { details.open = true; })`);
    await fill('form:has(input[placeholder="Nouveau chapitre"])', { title: "Modèle OSI" });
    await chrome.waitForText("1. Modèle OSI");
    await chrome.evaluate(`document.querySelectorAll("details").forEach((details) => { details.open = true; })`);
    await fill("form:has(input[name=notions])", { notions: "encapsulation, TCP, UDP, PDU" });
    await chrome.waitForText("Notions enregistrées.");
    // Suggestions match the Studio label "Réseaux": link both network documents to the subject.
    await click("Rattacher « Modèle OSI et encapsulation »");
    await chrome.waitForText("« Modèle OSI et encapsulation » rattaché.");
    await click("Rattacher « TD — Adressage IPv4 »");
    await chrome.waitForText("« TD — Adressage IPv4 » rattaché.");
    await chrome.waitForText("Maîtrise estimée : Non évalué");

    chrome.events.exceptions.length = 0;
    chrome.events.consoleErrors.length = 0;
    await click("S'entraîner sur ce chapitre", "a");
    await chrome.waitFor("/academic/practice");
    await chrome.waitForText("Commencer la séance");
    await click("Commencer la séance");
    await chrome.waitForText("Valider ma réponse");

    const STORE = "engineer-learning-os:chapter-mastery:v1";
    const started = await readJson(STORE);
    const session = started.sessions[0];
    assert.equal(session.status, "IN_PROGRESS");
    assert.ok(session.items.length >= 2);
    assert.ok(session.items.every((item) => item.answer === null && item.sources.length > 0 && item.hints.length === 3));
    assert.ok(session.items.filter((item) => item.kind === "CHOICE").every((item) => item.choices.includes(item.expected)));
    const openItems = session.items.filter((item) => item.kind === "OPEN");
    assert.equal(openItems.length, 2, "four notions → two open questions");
    assert.equal(session.items[0].kind, "CHOICE");
    // The expected answer is committed but not displayed before answering.
    assert.equal(await chrome.evaluate(`document.body.innerText.includes("Réponse attendue")`), false);
    for (const width of [320, 375, 390, 430, 768]) {
      await chrome.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 2, mobile: width < 768 }, chrome.sessionId);
      await new Promise((resolve) => setTimeout(resolve, 150));
      const overflow = await chrome.evaluate("document.documentElement.scrollWidth - window.innerWidth");
      assert.ok(overflow <= 0, `/academic/practice overflows by ${overflow}px at ${width}px`);
    }
    await chrome.send("Emulation.clearDeviceMetricsOverride", {}, chrome.sessionId);

    // React-controlled textarea: set the value through the native setter so onChange fires.
    const typeExplanation = (text) => chrome.evaluate(`(() => {
      const area = document.querySelector('textarea[name=explanation]');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(area, ${JSON.stringify(text)});
      area.dispatchEvent(new Event("input", { bubbles: true }));
    })()`);
    let openSeen = 0;
    for (const [index, item] of session.items.entries()) {
      if (item.kind === "CHOICE") {
        if (index === 0) {
          await click("Demander un indice (1/3)");
          await chrome.waitForText("Indice 1 : " + item.hints[0]);
        }
        const answer = index === 0 ? item.choices.find((option) => option !== item.expected) : item.expected;
        await chrome.evaluate(`[...document.querySelectorAll('input[name=choice]')].find((input) => input.value === ${JSON.stringify(answer)}).click()`);
        await click("Valider ma réponse");
        await chrome.waitForText(index === 0 ? "Réponse incorrecte" : "Bonne réponse");
        await chrome.waitForText("Réponse attendue : " + item.expected);
      } else {
        const first = openSeen === 0;
        openSeen += 1;
        await typeExplanation(first ? "Je ne sais pas vraiment." : item.expected);
        await click("Valider ma réponse");
        await chrome.waitForText(first ? "Pas encore acquis" : "Réussi : 100 % des idées clés");
        await chrome.waitForText("Idées manquantes");
        await chrome.waitForText("Définition de référence");
        if (first) {
          await click("Contester cette correction");
          await chrome.waitForText("Correction contestée");
        }
      }
      assert.ok(await chrome.evaluate(`Boolean(document.querySelector('a[href^="/studio?doc=e2e-"]'))`), "the source is linked");
      await click(index === session.items.length - 1 ? "Voir le bilan" : "Question suivante");
    }
    const fullyRight = session.items.length - 2; // first choice wrong, first open not acquired
    await chrome.waitForText(`Bilan : ${fullyRight}/${session.items.length} réponse`);

    const done = await readJson(STORE);
    assert.equal(done.sessions[0].status, "COMPLETED");
    assert.equal(done.evidence.length, 1);
    assert.deepEqual(
      [done.evidence[0].itemCount, done.evidence[0].correctCount, done.evidence[0].hintsUsed, done.evidence[0].assistance, done.evidence[0].skills.EXPLANATION.items],
      [session.items.length, fullyRight, 1, "HINTS", 2],
    );
    assert.equal(done.contests.length, 1);
    assert.equal(done.sessions[0].items.find((item) => item.kind === "OPEN").credit, 0, "a contest never changes the score");
    assert.ok(done.evidence[0].sourceDocumentIds.every((id) => id.startsWith("e2e-syn-reseaux")));
    await chrome.waitForText("chapter-mastery-v2");
    await chrome.waitForText("Explication sans aide");
    await chrome.waitForText("correction contestée");
    assert.deepEqual(chrome.events.exceptions, [], "practice runtime exceptions");
    assert.deepEqual(chrome.events.consoleErrors, [], "practice console errors");

    // Back in the workspace, the chapter shows the estimate (never more than partial understanding).
    await click("Retour à mon cursus", "a");
    await chrome.waitFor("/academic");
    await chrome.evaluate(`document.querySelectorAll("details").forEach((details) => { details.open = true; })`);
    await chrome.waitForText("bonnes réponses");
    const label = await chrome.evaluate(`document.body.innerText.match(/Maîtrise estimée : ([^·\\n]+)/)?.[1].trim()`);
    assert.ok(["Découverte", "En acquisition", "Compréhension partielle"].includes(label), label);
  } finally {
    await chrome.close();
  }
});
