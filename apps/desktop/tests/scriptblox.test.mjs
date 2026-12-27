import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../frontend/app/workspace/scriptblox.js", import.meta.url), "utf8");
const context = vm.createContext({ ExodusExecutor: {}, URL, URLSearchParams });
vm.runInContext(source, context);
const search = context.ExodusExecutor.searchScriptBlox;

test("searches free, unpatched scripts and maps source text", async () => {
  let requested;
  const results = await search(" blox fruits ", { fetcher: async (url) => {
    requested = new URL(url);
    return { ok: true, json: async () => ({ result: { scripts: [
      { _id: "a", title: "Example", script: "print(1)", scriptType: "free", isPatched: false, game: { name: "Blox Fruits" } },
      { _id: "b", title: "Paid", script: "print(2)", scriptType: "paid" },
      { _id: "c", title: "Patched", script: "print(3)", isPatched: true },
    ] } }) };
  } });
  assert.equal(requested.hostname, "scriptblox.com");
  assert.equal(requested.searchParams.get("q"), "blox fruits");
  assert.equal(requested.searchParams.get("patched"), "0");
  assert.equal(results.length, 1);
  assert.equal(results[0].text, "print(1)");
  assert.equal(results[0].origin, "ScriptBlox");
});

test("does not request for one character and rejects invalid responses", async () => {
  let called = false;
  assert.equal((await search("x", { fetcher: () => { called = true; } })).length, 0);
  assert.equal(called, false);
  await assert.rejects(search("test", { fetcher: async () => ({ ok: true, json: async () => ({}) }) }), /inválida/);
});
