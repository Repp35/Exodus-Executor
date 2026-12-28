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

test("switching data folders flushes the current library and reloads the destination", async () => {
  for (const saved of [true, false]) {
    const events = [];
    const w = {
      Content: { inert: false },
      Options: { baseFolder: { SetValue() {} } },
      Files: { flush: async () => { events.push("flush"); return saved; }, closeStorage: () => events.push("close") },
      FlushUIOptions: async () => {}, SaveExecutorPreferences: async () => {},
      Notify() {},
    };
    const ctx = vm.createContext({
      ExodusExecutor: {}, location: { reload: () => events.push("reload") },
      window: { __TAURI__: { core: { invoke: async command => {
        if (command === "pick_base_dir") return "new-data";
        events.push(command);
        return "new-data";
      } } } },
    });
    vm.runInContext(readFileSync(new URL("../frontend/app/settings/storage.js", import.meta.url), "utf8"), ctx);
    await ctx.ExodusExecutor.storageSettings(w).actions.chooseBaseDir();
    if (saved) assert.deepEqual(events, ["flush", "set_base_dir", "close", "reload"]);
    else {
      assert.deepEqual(events, ["flush", "get_base_dir"]);
      assert.equal(w.Content.inert, false);
    }
  }
});
