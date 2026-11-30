// Headless Chrome driver over the DevTools protocol, shared by the browser integration tests.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";

export const CHROME = process.env.ELOS_TEST_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";


export const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function openChrome() {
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
