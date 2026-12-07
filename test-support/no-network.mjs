/**
 * Test-suite guard: the suite must never reach the real network.
 *
 * Every upstream provider (OpenCode, DeepSeek, OpenRouter, models.dev) is a
 * paid, credentialed service, so a test that quietly calls one would make the
 * suite depend on the network and on an API key. Tests are expected to stub
 * `globalThis.fetch` instead — that stub replaces this guard for the duration
 * of the test, and restoring the previous value puts the guard back.
 *
 * Loopback addresses and the reserved `.invalid` / `.test` / `.example` TLDs
 * stay reachable, because the adapter's own tests talk to a local server.
 */

const realFetch = globalThis.fetch;

const allowedHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"]);

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function isAllowed(host) {
  return host === "" || allowedHosts.has(host) || [".localhost", ".invalid", ".test", ".example"].some((suffix) => host.endsWith(suffix));
}

globalThis.fetch = async function guardedFetch(input, init) {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const host = hostOf(raw);
  if (!isAllowed(host)) {
    throw new Error(`Blocked outbound request to "${host}": the test suite must not use the network — stub globalThis.fetch instead.`);
  }
  return realFetch(input, init);
};
