import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { providerRegistry } from "../src/providers/registry.js";

/**
 * The README pair is the only user-facing documentation, and it is written in
 * two languages. These checks keep the two files in step with each other and
 * with the code, so "document the new endpoint in both READMEs" becomes a
 * failing test instead of a review comment.
 */

const repoRoot = new URL("../../", import.meta.url);
// Normalize line endings: Windows checkouts turn source files into CRLF, and
// these checks anchor on line structure.
const read = (path: string) => readFileSync(new URL(path, repoRoot), "utf8").replace(/\r\n/g, "\n");
const english = read("README.md");
const chinese = read("README.zh-CN.md");

function section(text: string, heading: RegExp): string {
  const start = text.search(heading);
  assert.notEqual(start, -1, `no section matching ${heading}`);
  const rest = text.slice(start);
  const end = rest.slice(1).search(/^## /m);
  return end === -1 ? rest : rest.slice(0, end + 1);
}

function documentedCommands(text: string): string[] {
  return [...text.matchAll(/^### `([^`]+)`$/gm)].map((match) => match[1] ?? "").filter(Boolean);
}

function documentedEndpoints(text: string): string[] {
  return [...new Set([...text.matchAll(/\b(GET|POST|PUT|DELETE) (\/[A-Za-z0-9_\-/{}.]+)/g)].map((match) => `${match[1]} ${match[2]}`))].sort();
}

function modelTable(text: string, heading: RegExp): string[] {
  const rows = section(text, heading).split("\n").filter((line) => line.trim().startsWith("| `"));
  return rows.flatMap((row) => (row.split("|")[1] ?? "").split(/,|、/).map((id) => id.trim().replace(/`/g, "")).filter(Boolean)).sort();
}

test("both READMEs document exactly the commands the CLI offers", () => {
  const cli = execFileSync(process.execPath, [fileURLToPath(new URL("../src/cli.js", import.meta.url)), "help"], { encoding: "utf8" });
  const commands = cli.split("Commands:")[1]?.split("\n").filter((line) => /^ {2}\S/.test(line) && !line.trim().startsWith("-")).map((line) => line.trim().split(/\s+/)[0] ?? "").filter(Boolean).sort() ?? [];
  assert.ok(commands.length > 0, "the CLI help must list its commands");
  assert.deepEqual(documentedCommands(english).sort(), commands, "README.md must document every CLI command");
  assert.deepEqual(documentedCommands(chinese).sort(), commands, "README.zh-CN.md must document every CLI command");
});

test("both READMEs document exactly the endpoints the adapter serves", () => {
  const source = read("src/server.ts");
  const served = new Set<string>();
  for (const match of source.matchAll(/pathname === "([^"]+)" && request\.method === "(\w+)"/g)) served.add(`${match[2]} ${match[1]}`);
  for (const match of source.matchAll(/pathname\.startsWith\("([^"]+)"\) && request\.method === "(\w+)"/g)) served.add(`${match[2]} ${(match[1] ?? "").replace(/\/$/, "")}/{id}`);
  // The three message endpoints are picked by a ternary chain and share one
  // method guard further down.
  const spec = source.match(/const endpointSpec =([\s\S]*?);\n/)?.[1] ?? "";
  const specMethod = source.match(/!endpointSpec \|\| request\.method !== "(\w+)"/)?.[1] ?? "POST";
  for (const match of spec.matchAll(/pathname === "([^"]+)"/g)) served.add(`${specMethod} ${match[1]}`);
  assert.ok(served.size > 0, "src/server.ts must declare its routes");
  assert.deepEqual(documentedEndpoints(english), [...served].sort(), "README.md must document every endpoint the adapter serves");
  assert.deepEqual(documentedEndpoints(chinese), [...served].sort(), "README.zh-CN.md must document every endpoint the adapter serves");
});

test("both READMEs list the model catalog the registry falls back to", () => {
  const opencode = providerRegistry.find((provider) => provider.id === "opencode");
  assert.ok(opencode, "the registry must define the opencode provider");
  const catalog = opencode.models.map((model) => model.model).sort();
  assert.deepEqual(modelTable(english, /^## Models and Routing$/m), catalog, "README.md must list every model of the fallback catalog");
  assert.deepEqual(modelTable(chinese, /^## 模型和路由$/m), catalog, "README.zh-CN.md must list every model of the fallback catalog");
});

test("both READMEs document the credential variables of every built-in provider", () => {
  for (const provider of providerRegistry.filter((entry) => !entry.custom)) {
    for (const text of [english, chinese]) {
      assert.ok(text.includes(`AGENTX_${provider.apiKeyEnv}`), `the README must document AGENTX_${provider.apiKeyEnv}`);
      assert.ok(text.includes(provider.apiKeyEnv), `the README must document the legacy ${provider.apiKeyEnv}`);
    }
  }
});
