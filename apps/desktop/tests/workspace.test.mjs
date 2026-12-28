import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { randomUUID } from "node:crypto";

const source = name => readFileSync(new URL("../frontend/app/workspace/" + name, import.meta.url), "utf8");
function memoryIndexedDB() {
  const records = new Map();
  const writes = [];
  const database = {
    createObjectStore() {},
    close() {},
    transaction() {
      let pending = 0, completed = false;
      const tx = {
        objectStore: () => ({
          get(key) {
            const request = {};
            pending++;
            queueMicrotask(() => {
              request.result = structuredClone(records.get(key));
              request.onsuccess?.();
              pending--;
              complete();
            });
            return request;
          },
          put(value, key) { records.set(key, structuredClone(value)); writes.push(key); },
          delete(key) { records.delete(key); writes.push("-" + key); },
        }),
      };
      function complete() {
        queueMicrotask(() => {
          if (!pending && !completed) { completed = true; tx.oncomplete?.(); }
        });
      }
      complete();
      return tx;
    },
  };
  return {
    records, writes,
    open() {
      const request = { result: database };
      queueMicrotask(() => request.onsuccess?.());
      return request;
    },
  };
}
function sandbox(legacy = null, indexedDB = memoryIndexedDB()) {
  const messages = [];
  const local = new Map(legacy ? [["exodus.workspace.v1", legacy]] : []);
  const signaler = new EventTarget(), document = new EventTarget();
  const ctx = vm.createContext({
    ExodusExecutor: {},
    ExodusCore: {
      storage: {
        get: (k, d) => local.get(k) ?? d,
        set: (k, v) => { local.set(k, structuredClone(v)); return true; },
      },
      el() { throw new Error("Unexpected DOM operation"); },
    },
    indexedDB,
    localStorage: { removeItem: k => local.delete(k) },
    window: signaler, document, console, crypto: { randomUUID },
    setTimeout, clearTimeout, structuredClone, Event,
  });
  for (const file of ["catalog.js", "storage.js", "files.js", "shared.js"])
    vm.runInContext(source(file), ctx, { filename: file });
  let callbacks, text = "";
  ctx.ExodusEditor = (_node, changed) => ({
    open(doc) { text = doc; },
    snapshot() { return { state: text }; },
    focus() {},
    clear() { text = ""; changed(text); },
    destroy() {},
  });
  ctx.ExodusExecutor.scriptForm = () => () => {};
  const controller = new AbortController();
  const w = {
    signal: controller.signal,
    ExecutorPreferences: { restoreTabs: true },
    SelectTab() {},
    Notify(...args) { messages.push(args); },
    Dialog(options) { callbacks = options; },
  };
  return { ctx, w, local, indexedDB, messages, controller, getDialog: () => callbacks };
}
const record = (id, size = 1) => ({ id, name: id + ".luau", text: "a".repeat(size) });

test("starts with a blank script without the old welcome template", async () => {
  const s = sandbox();
  const f = await s.ctx.ExodusExecutor.files(s.w, () => {});
  assert.equal(f.active().name, "Script 1.luau");
  assert.equal(f.active().text, "");
  assert.equal(f.templates[0].id, "model1");
  assert.equal(f.templates.some(t => t.name === "Boas-vindas.luau"), false);
});

test("migrates legacy data, writes only changed records and loads large libraries", async () => {
  const saved = Array.from({ length: 260 }, (_, i) => record("saved-" + i, 30_000));
  const tabs = Array.from({ length: 80 }, (_, i) => record("tab-" + i, 1000));
  const initial = { tabs, saved, active: tabs[33].id };
  const s = sandbox(initial);
  const store = await s.ctx.ExodusExecutor.workspaceStorage("exodus.workspace.v1");
  assert.equal(store.value.saved.length, 260);
  assert.equal(await store.write(initial), true);
  assert.equal(s.local.size, 0);
  s.indexedDB.writes.length = 0;
  tabs[33].text = "new content";
  await store.write(initial);
  assert.deepEqual(s.indexedDB.writes, ["exodus.workspace.v1:tabs:tab-33"]);
  s.indexedDB.writes.length = 0;
  await store.write(initial);
  assert.equal(s.indexedDB.writes.length, 0);
  const reloaded = await s.ctx.ExodusExecutor.workspaceStorage("exodus.workspace.v1");
  assert.equal(reloaded.value.saved.length, 260);
  assert.equal(reloaded.value.tabs.length, 80);
  assert.equal(reloaded.value.tabs[33].text, "new content");
  assert.equal(reloaded.value.active, "tab-33");
});

test("many tabs: unique names, correct active neighbor, preserved text and drafts", async () => {
  const original = { tabs: [record("start")], saved: [record("saved")], active: "start" };
  const s = sandbox(original);
  const f = await s.ctx.ExodusExecutor.files(s.w, () => {});
  f.mount({}, () => {}, () => {});
  for (let i = 0; i < 100; i++) f.newTab();
  assert.equal(f.db.tabs.length, 101);
  assert.equal(new Set(f.db.tabs.map(t => t.name)).size, 101);
  const active = f.active();
  const previous = f.db.tabs.at(-2);
  f.close(active);
  assert.equal(f.active().id, previous.id);
  const saved = f.db.saved[0];
  f.open(saved);
  assert.equal(f.active().saved, saved.id);
  const draft = f.active();
  f.erase(saved);
  s.getDialog().Callback();
  assert.equal(f.db.saved.length, 0);
  assert.equal(draft.text, saved.text);
  assert.equal(draft.saved, undefined);
  assert.equal(draft.imported, true);
  await f.flush();
  s.indexedDB.writes.length = 0;
  await f.flush();
  assert.equal(s.indexedDB.writes.length, 0);
  s.controller.abort();
});

test("recovers valid data from malformed legacy items without discarding library", async () => {
  const s = sandbox({ tabs: [null, record("ok")], saved: [record("keep"), {}, record("keep")], active: "missing" });
  const f = await s.ctx.ExodusExecutor.files(s.w, () => {});
  assert.equal(f.db.saved.length, 1);
  assert.equal(f.active().text, "");
  assert.equal(f.db.tabs.length, 1);
});

test("search across names, code and descriptions; cache invalidates on edits", () => {
  const s = sandbox();
  const { match } = s.ctx.ExodusExecutor.workspaceHelpers;
  const t = { name: "Script", text: "Olá mundo", desc: "exemplo" };
  assert.equal(match(t, "  OLÁ "), true);
  assert.equal(match(t, "exemplo"), true);
  assert.equal(match(t, "outro"), false);
  t.text = "Outro";
  assert.equal(match(t, "outro"), true);
  assert.equal(match(t, "olá"), false);
});

test("restarting discards temporary tabs and unsaved edits but keeps saved scripts", async () => {
  const saved = record("saved");
  const s = sandbox({
    saved: [saved], active: "draft",
    tabs: [{ ...record("clean"), saved: saved.id, name: saved.name, text: "unsaved edit" }, { ...record("draft"), imported: true }],
  });
  const f = await s.ctx.ExodusExecutor.files(s.w, () => {});
  assert.equal(f.db.tabs.length, 1);
  assert.equal(f.active().name, "Script 1.luau");
  assert.equal(f.active().text, "");
  assert.equal(f.db.saved[0].text, saved.text);
});

test("closing modified tabs requires a choice and deleting active tab does not clear a neighbor", async () => {
  const s = sandbox();
  const f = await s.ctx.ExodusExecutor.files(s.w, () => {});
  f.mount({}, () => {}, () => {});
  f.active().text = "a";
  f.newTab();
  f.active().text = "b";
  f.select(f.db.tabs[0]);
  f.close(f.active());
  assert.equal(f.db.tabs.length, 2);
  assert.equal(s.getDialog().Alternate.Text, "Salvar e fechar");
  s.getDialog().Callback();
  assert.equal(f.active().text, "b");
  assert.equal(f.db.tabs.length, 1);
  await f.flush();
  s.controller.abort();
});

test("script name normalization is shared and rejects Windows reserved names", () => {
  const s = sandbox();
  const { scriptName } = s.ctx.ExodusExecutor.workspaceHelpers;
  assert.equal(scriptName(" my script "), "my script.luau");
  assert.equal(scriptName("code.lua"), "code.lua");
  for (const name of ["", "..", ".lua", "bad/name", "a:b", "CON.lua", "lpt2.txt"])
    assert.equal(scriptName(name), null);
});
