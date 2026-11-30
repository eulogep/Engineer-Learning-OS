// Run against a production server: ELOS_ROUTE_TEST_ORIGIN (default http://127.0.0.1:3100).
// node:http is used because fetch forbids setting Host, which the rebinding check needs.
import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";

const ORIGIN = process.env.ELOS_ROUTE_TEST_ORIGIN ?? "http://127.0.0.1:3100";
const { hostname, port, host: ownHost } = new URL(ORIGIN);

function send(method, path, headers = {}, body) {
  return new Promise((resolve, reject) => {
    const request = http.request({ hostname, port, method, path, headers: { host: ownHost, ...headers } }, (response) => {
      let data = "";
      response.on("data", (chunk) => (data += chunk));
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: data }));
    });
    request.on("error", reject);
    if (body !== undefined) request.end(JSON.stringify(body));
    else request.end();
  });
}

const json = { "content-type": "application/json" };
const payload = { delimiter: "comma", anomalyId: "HX-201", explanation: "I inspect the preview and verify each field appears in a separate column." };

test("pages carry the security headers", async () => {
  for (const path of ["/", "/data", "/api/daily-mission"]) {
    const response = await send("GET", path);
    assert.equal(response.headers["x-content-type-options"], "nosniff", path);
    assert.equal(response.headers["x-frame-options"], "DENY", path);
    assert.match(response.headers["content-security-policy"] ?? "", /frame-ancestors 'none'/, path);
    assert.match(response.headers["permissions-policy"] ?? "", /microphone=\(self\)/, path);
    assert.equal(response.headers["referrer-policy"], "strict-origin-when-cross-origin", path);
  }
});

test("a cross-origin state change is refused before reaching the route", async () => {
  const response = await send("POST", "/api/assessment/excel-held-out", { ...json, origin: "https://attacker.example" }, payload);
  assert.equal(response.status, 403);
  assert.equal(JSON.parse(response.body).code, "ORIGIN_MISMATCH");
  assert.equal(response.headers["cache-control"], "no-store");
});

test("a cross-site fetch is refused, even without Origin", async () => {
  const response = await send("POST", "/api/notebooklm/execute", { ...json, "sec-fetch-site": "cross-site" }, {});
  assert.equal(response.status, 403);
  assert.equal(JSON.parse(response.body).code, "CROSS_SITE_REQUEST");
});

test("DNS rebinding: a foreign Host is refused, even for GET and with a matching Origin", async () => {
  const read = await send("GET", "/api/daily-mission", { host: "rebind.attacker.example:3100" });
  assert.equal(read.status, 403);
  assert.equal(JSON.parse(read.body).code, "HOST_NOT_ALLOWED");
  const write = await send("POST", "/api/correction", { ...json, host: "rebind.attacker.example:3100", origin: "http://rebind.attacker.example:3100" }, {});
  assert.equal(write.status, 403);
});

test("same-origin and non-browser requests still reach the routes", async () => {
  const sameOrigin = await send("POST", "/api/assessment/excel-held-out", { ...json, origin: ORIGIN, "sec-fetch-site": "same-origin" }, payload);
  assert.notEqual(sameOrigin.status, 403);
  assert.equal(sameOrigin.status, 200);
  const script = await send("POST", "/api/assessment/excel-held-out", json, payload);
  assert.equal(script.status, 200);
  const read = await send("GET", "/api/daily-mission");
  assert.notEqual(read.status, 403);
});

test("pages are not affected by the API guard", async () => {
  const response = await send("GET", "/", { host: "rebind.attacker.example:3100" });
  // The guard only covers /api; page HTML holds no private data (it lives in the browser).
  assert.notEqual(response.status, 403);
});
