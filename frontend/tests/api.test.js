import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { api } from "../src/api.js";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test("requests include cookies and JSON writes use the expected method", async () => {
  let sent;
  globalThis.fetch = async (url, options) => {
    sent = { url, options };
    return { ok: true, json: async () => ({ id: "factory" }) };
  };
  const result = await api("/api/supplier/factory", { method: "POST", body: { name: "Factory" } });
  assert.equal(result.id, "factory");
  assert.equal(sent.options.credentials, "include");
  assert.equal(sent.options.method, "POST");
  assert.equal(sent.options.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(sent.options.body), { name: "Factory" });
});

test("errors retain status but never display raw backend contents", async () => {
  globalThis.fetch = async () => ({ ok: false, status: 409, json: async () => ({ detail: "private-database-diagnostic" }) });
  await assert.rejects(api("/api/supplier/factory"), error => error.status === 409 && !error.message.includes("private"));
});

test("session expiry notifies the authentication provider", async () => {
  const oldWindow = globalThis.window;
  const target = new EventTarget();
  globalThis.window = target;
  let expired = false;
  target.addEventListener("textech:session-expired", () => { expired = true; });
  globalThis.fetch = async () => ({ ok: false, status: 401 });
  try { await assert.rejects(api("/api/auth/me"), { status: 401 }); assert.equal(expired, true); }
  finally { globalThis.window = oldWindow; }
});

test("network failures have a safe actionable message", async () => {
  globalThis.fetch = async () => { throw new Error("private-network-detail"); };
  await assert.rejects(api("/api/factories"), error => error.message.includes("Unable to reach TexTech") && !error.message.includes("private"));
});

test("cancelled page requests stay cancelled", async () => {
  const cancelled = new DOMException("Aborted", "AbortError");
  globalThis.fetch = async () => { throw cancelled; };
  await assert.rejects(api("/api/factories"), { name: "AbortError" });
});

test("malformed or unexpected successful responses are rejected", async () => {
  for (const value of [null, "unexpected", []]) {
    globalThis.fetch = async () => ({ ok: true, json: async () => value });
    await assert.rejects(api("/api/factories"), /unexpected response/);
  }
  globalThis.fetch = async () => ({ ok: true, json: async () => { throw new SyntaxError(); } });
  await assert.rejects(api("/api/factories"), /unexpected response/);
});
