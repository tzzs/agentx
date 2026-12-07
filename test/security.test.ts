import test from "node:test";
import assert from "node:assert/strict";
import { startAdapter } from "../src/server.js";
import { createUsageStore } from "../src/usage/storage.js";
import { registerCustomProvider, unregisterCustomProvider } from "../src/providers/registry.js";

/**
 * The upstream key must stay inside the adapter. The client only ever sees a
 * per-process local token, and the adapter's own logs must never print the
 * upstream key — both rules used to be prose only.
 */

const upstreamKey = "sk-upstream-secret-value";
let providerId: string;

test.before(() => {
  providerId = registerCustomProvider({ name: "Security Test Provider", baseUrl: "http://security-upstream.invalid", protocol: "chat-completions", model: "sec-x" }).id;
});
test.after(() => { unregisterCustomProvider(providerId); });

test("debug logging never prints the upstream key", async () => {
  const store = await createUsageStore({ backend: "memory" });
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const logged: string[] = [];
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : input.url;
    if (url.includes("127.0.0.1")) return originalFetch(input, init);
    return new Response(JSON.stringify({ id: "c1", choices: [{ message: { content: "OK" } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  console.error = (...args: unknown[]) => { logged.push(args.map(String).join(" ")); };
  const adapter = await startAdapter({ host: "127.0.0.1", port: 0, model: "sec-x", provider: providerId, apiKey: upstreamKey, logLevel: "debug", retry: 0 }, { store });
  try {
    const response = await fetch(`http://127.0.0.1:${adapter.port}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${adapter.token}` },
      body: JSON.stringify({ model: "sec-x", messages: [{ role: "user", content: "hi" }] }),
    });
    assert.equal(response.status, 200);
    assert.ok(logged.length > 0, "debug mode must log something for this request");
    for (const line of logged) assert.ok(!line.includes(upstreamKey), `the upstream key leaked into a log line: ${line}`);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
    await adapter.close();
  }
});

test("every adapter start mints a fresh local token that is not the upstream key", async () => {
  const store = await createUsageStore({ backend: "memory" });
  const config = { host: "127.0.0.1", port: 0, model: "sec-x", provider: providerId, apiKey: upstreamKey, logLevel: "info", retry: 0 };
  const first = await startAdapter(config, { store });
  const second = await startAdapter(config, { store });
  try {
    assert.notEqual(first.token, upstreamKey);
    assert.notEqual(first.token, second.token);
    assert.ok(first.token.length > 0 && second.token.length > 0);
  } finally {
    await first.close();
    await second.close();
  }
});
