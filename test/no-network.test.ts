import test from "node:test";
import assert from "node:assert/strict";

// The guard lives in test-support/no-network.mjs and is installed through
// `node --test --import`. This test fails if that wiring is ever dropped.
test("the test suite cannot reach the real network", async () => {
  assert.equal(globalThis.fetch.name, "guardedFetch", "the network guard must be installed — `npm test` has to pass --import test-support/no-network.mjs");
  await assert.rejects(() => fetch("https://opencode.ai/zen/go/v1/models"), /must not use the network/);
});
