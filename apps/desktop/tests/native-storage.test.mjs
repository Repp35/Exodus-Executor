import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../frontend/app/workspace/storage.js", import.meta.url), "utf8");
const key = "exodus.workspace.v1";
function storage(invoke, legacy = null) {
  const ctx = vm.createContext({
    window: { __TAURI__: { core: { invoke } } },
    ExodusExecutor: {}, ExodusCore: { storage: { get: () => legacy, set: () => true } },
    indexedDB: { open: () => { throw new Error("IndexedDB indisponível"); } },
    console: { warn() {} },
  });
  vm.runInContext(source, ctx);
  return ctx.ExodusExecutor.workspaceStorage(key);
}

test("migrates an older workspace after the first successful native write", async () => {
  const legacy = { active: "one", tabs: [{ id: "one", name: "a", text: "code" }], saved: [] };
  const calls = [];
  const store = await storage(async (command, args) => {
    calls.push([command, args]);
    if (command === "read_workspace") return null;
  }, legacy);
  assert.equal(store.value, legacy);
  assert.equal(await store.write(legacy), true);
  assert.deepEqual(calls.map(([command]) => command), ["read_workspace", "write_workspace"]);
  assert.equal(calls[1][1].state, legacy);
});

test("refuses writes when the native workspace cannot be read", async () => {
  let calls = 0;
  const store = await storage(async () => { calls++; throw new Error("invalid JSON"); });
  assert.equal(store.mode, "unavailable");
  assert.equal(await store.write({ tabs: [], saved: [] }), false);
  assert.equal(calls, 1);
});
