import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

test("reset requires APAGAR and clears only Exodus data before reload", async () => {
  const events = [];
  const values = new Map([
    ["Exodus Executor", "{}"],
    ["Exodus Executor.glassRevision", "2"],
    ["exodus.executor.preferences", "{}"],
    ["exodus.workspace.v1", "{}"],
    [JSON.stringify(["Exodus Executor", "ExodusUi", "perfil"]), "{}"],
    ["another.app", "keep"],
  ]);
  const localStorage = {
    getItem: key => values.get(key) ?? null,
    removeItem: key => values.delete(key),
    ownKeys: () => [...values.keys()],
    getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  };
  let dialog;
  const w = {
    Name: "Exodus Executor",
    Content: { inert: false },
    Files: { flush: async () => events.push("flush"), closeStorage: () => events.push("close") },
    FlushUIOptions: async () => events.push("ui"),
    SaveExecutorPreferences: async () => events.push("preferences"),
    Dialog: options => { dialog = options; },
    Notify: () => assert.fail("Reset must not fail"),
  };
  const ctx = vm.createContext({
    ExodusExecutor: {}, w, localStorage: new Proxy(localStorage, {
      ownKeys: target => target.ownKeys(),
      getOwnPropertyDescriptor: target => target.getOwnPropertyDescriptor(),
    }),
    document: { createElement: () => ({
      value: "", setAttribute() {}, setCustomValidity(message) { this.error = message; },
      reportValidity() { return !this.error; },
    }) },
    indexedDB: { deleteDatabase(name) {
      assert.equal(name, "exodus.workspace");
      events.push("indexeddb");
      const request = {};
      queueMicrotask(() => request.onsuccess());
      return request;
    } },
    window: { __TAURI__: { core: { invoke: async name => {
      assert.equal(name, "reset_exodus");
      events.push("native");
    } } } },
    location: { reload: () => events.push("reload") },
  });
  const code = readFileSync(new URL("../frontend/app/settings/storage.js", import.meta.url), "utf8");
  vm.runInContext(code, ctx);
  ctx.ExodusExecutor.storageSettings(w).actions.resetExodus();
  const input = { append(element) { this.field = element; } };
  dialog.Build(input);
  assert.equal(dialog.Danger, true);
  assert.equal(dialog.Validate(), false);
  input.field.value = "APAGAR";
  assert.equal(dialog.Validate(), true);
  await dialog.Callback();
  assert.deepEqual(events.slice(-4), ["native", "close", "indexeddb", "reload"]);
  assert.deepEqual([...values.keys()], ["another.app"]);
});
