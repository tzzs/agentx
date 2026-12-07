import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as catalog from "../src/catalog.js";

/**
 * Architecture rules that used to live in prose (CLAUDE.md / docs/architecture.md).
 * Each one is a layering boundary the compiler cannot see, so it is asserted here.
 */

const repoRoot = new URL("../../", import.meta.url);
// Normalize line endings: Windows checkouts turn source files into CRLF.
const read = (path: string) => readFileSync(new URL(path, repoRoot), "utf8").replace(/\r\n/g, "\n");

test("the usage core never reaches into the provider adapters", () => {
  for (const file of ["types.ts", "collector.ts", "storage.ts", "cli.ts"]) {
    assert.doesNotMatch(read(`src/usage/${file}`), /providers\/usage/, `src/usage/${file} must not import the provider adapters — the core only understands TokenUsage`);
  }
});

test("the provider adapters only map fields, they never touch storage or the collector", () => {
  for (const file of ["openai.ts", "anthropic.ts", "index.ts"]) {
    const imports = [...read(`src/providers/usage/${file}`).matchAll(/from "(\.\.\/\.\.\/usage\/[^"]+)"/g)].map((match) => match[1]);
    for (const target of imports) {
      assert.equal(target, "../../usage/types.js", `src/providers/usage/${file} may only import the TokenUsage types, not ${target}`);
    }
  }
});

test("every upstream protocol has a usage adapter", () => {
  const union = read("src/providers/types.ts").match(/export type ProviderProtocol =([^;]+);/)?.[1] ?? "";
  const protocols = [...union.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  assert.ok(protocols.length > 0, "ProviderProtocol must stay a union of literal protocol names");
  const adapted = [...read("src/providers/usage/index.ts").matchAll(/case "([^"]+)":/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(adapted)].sort(), [...protocols].sort(), "a new protocol needs its own usage adapter");
});

test("the routing module stays free of protocol translation", () => {
  const source = read("src/catalog.ts");
  assert.doesNotMatch(source, /from "\.\/convert\//, "catalog.ts routes models, it does not translate protocols");
  for (const name of Object.keys(catalog)) {
    assert.doesNotMatch(name, /^(to|from|pipe)[A-Z]/, `catalog.ts must not export the conversion function "${name}"`);
  }
});

test("the adapter records usage for every request it forwards", () => {
  assert.match(read("src/server.ts"), /collector\.record\(/, "src/server.ts records usage after a successful request");
});

test("only the credential-management flow writes the shell profile", () => {
  // The launch path reads credentials from the profile but must never write
  // to it; only `agentx auth`/`agentx config` may, after an explicit confirm.
  assert.match(read("src/ui.ts"), /writeCredentialExport/, "the credential-management UI is the one writer");
  for (const file of ["src/cli.ts", "src/process.ts", "src/credentials.ts", "src/server.ts"]) {
    assert.doesNotMatch(read(file), /writeCredentialExport|upsertCredentialExport/, `${file} must not write the shell profile`);
  }
});
