import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../frontend/app/workspace/engine.js", import.meta.url), "utf8");

function setup(invoke, autoExecute = false) {
  const requests = [], notices = [], output = [], rows = [], statuses = [];
  const controller = new AbortController();
  const w = {
    signal: controller.signal,
    ExecutorPreferences: { autoExecute },
    SetClients: value => rows.push(value),
    SetStatus: value => statuses.push(value),
    SelectedClientIds: () => ["client-1"],
    Notify: (...args) => notices.push(args),
    Output: { append: (...args) => output.push(args) },
  };
  const context = vm.createContext({
    ExodusExecutor: {}, window: {}, TextEncoder, setInterval: () => 1, clearInterval() {},
  });
  vm.runInContext(source, context);
  const engine = context.ExodusExecutor.engine(w, { active: () => ({ text: "print('aba')" }) },
    async (command, args) => { requests.push([command, args]); return invoke(command, args); });
  return { engine, w, controller, requests, notices, output, rows, statuses };
}

test("refuses execution when the version profile is unavailable", async () => {
  const s = setup(async command => command === "engine_status" ? { state: "unavailable" } : []);
  await s.engine.execute("print('outro')");
  assert.deepEqual(s.requests.map(([command]) => command),
    ["engine_status", "engine_clients", "engine_status", "engine_clients"]);
  assert.equal(s.notices[0][0], "Execução indisponível");
  s.controller.abort();
});

test("a ready driver receives the chosen script and selected client", async () => {
  const s = setup(async command => command === "engine_status" ? { state: "ready" } :
    command === "engine_clients" ? [{ id: "client-1", name: "Roblox" }] : { accepted: true });
  await s.engine.started;
  await s.engine.execute("print('script salvo')");
  const [command, args] = s.requests.at(-1);
  assert.equal(command, "engine_execute");
  assert.equal(args.source, "print('script salvo')");
  assert.deepEqual(Array.from(args.clientIds), ["client-1"]);
  assert.equal(s.rows.length, 1);
  s.controller.abort();
});

test("driver failure is reported without claiming execution", async () => {
  const s = setup(async command => {
    if (command === "engine_status") return { state: "ready" };
    if (command === "engine_clients") return [];
    throw new Error("Falha no envio");
  });
  await s.engine.execute();
  assert.equal(s.notices.at(-1)[0], "Falha no envio");
  assert.equal(s.output.at(-1)[1], "error");
  s.controller.abort();
});

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test("coalesces refreshes and ignores double execution during initialization", async () => {
  const status = deferred();
  const s = setup(command => command === "engine_status" ? status.promise :
    command === "engine_clients" ? [] : { accepted: true });
  const first = s.engine.execute("first");
  const second = s.engine.execute("second");
  const refresh = s.w.RefreshEngineStatus();
  status.resolve({ state: "ready" });
  await Promise.all([first, second, refresh]);
  assert.equal(s.requests.filter(([cmd]) => cmd === "engine_status").length, 1);
  assert.equal(s.requests.filter(([cmd]) => cmd === "engine_execute").length, 1);
  assert.equal(s.requests.at(-1)[1].source, "first");
  s.controller.abort();
});

test("does not send or mutate the window after disposal during initialization", async () => {
  const status = deferred();
  const s = setup(() => status.promise);
  const execution = s.engine.execute("print(1)");
  s.controller.abort();
  status.resolve({ state: "ready" });
  await execution;
  assert.deepEqual(s.requests.map(([cmd]) => cmd), ["engine_status"]);
  assert.equal(s.rows.length + s.notices.length + s.output.length, 0);
});

test("disposal during client discovery suppresses late updates and execution", async () => {
  const clients = deferred();
  const s = setup(command => command === "engine_status" ? { state: "ready" } : clients.promise);
  await Promise.resolve();
  const execution = s.engine.execute();
  s.controller.abort();
  clients.resolve([{ id: "123", name: "Roblox" }]);
  await execution;
  assert.equal(s.rows.length + s.notices.length + s.output.length, 0);
  assert(!s.requests.some(([cmd]) => cmd === "engine_execute"));
});

test("refusal or missing acknowledgement never produces a success notification", async () => {
  for (const receipt of [undefined, null, {}, { accepted: false }]) {
    const s = setup(command => command === "engine_status" ? { state: "ready" } :
      command === "engine_clients" ? [] : receipt);
    await s.engine.execute();
    assert.equal(s.notices.at(-1)[0], "Falha no envio");
    s.controller.abort();
  }
});

test("validates empty scripts, UTF-8 byte limits and missing clients before sending", async () => {
  const s = setup(command => command === "engine_status" ? { state: "ready" } : []);
  await s.engine.execute("  ");
  assert.equal(s.notices.at(-1)[0], "Script vazio");
  await s.engine.execute("é".repeat(524289));
  assert.equal(s.notices.at(-1)[0], "Script muito grande");
  s.w.SelectedClientIds = () => [];
  let opened = 0;
  s.w.ShowClients = () => { opened++; };
  await s.engine.execute("print(1)");
  assert.equal(s.notices.at(-1)[0], "Nenhum cliente selecionado");
  assert.equal(opened, 1);
  assert(!s.requests.some(([cmd]) => cmd === "engine_execute"));
  s.controller.abort();
});

test("a failed send releases the guard for a deliberate retry", async () => {
  let calls = 0;
  const s = setup(command => {
    if (command === "engine_status") return { state: "ready" };
    if (command === "engine_clients") return [];
    if (++calls === 1) throw new Error("offline");
    return { accepted: true };
  });
  await s.engine.execute();
  await s.engine.execute();
  assert.equal(calls, 2);
  assert.equal(s.notices.at(-1)[0], "Solicitação aceita");
  s.controller.abort();
});

test("auto attach is unconditional and status follows confirmed clients", async () => {
  let attached = false, present = false;
  const s = setup(async command => {
    if (command === "engine_status") return { state: "ready" };
    if (command === "engine_clients")
      return present ? [{ id: "123", pid: 123, name: "Roblox", state: attached ? "attached" : "detected" }] : [];
    if (command === "engine_attach") {
      attached = true;
      return { attached: true };
    }
  });
  await s.engine.started;
  assert.equal(s.statuses.at(-1), false);
  present = true;
  await s.w.RefreshClients();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(s.requests.filter(([cmd]) => cmd === "engine_attach").length, 1);
  assert.equal(s.rows.at(-1)[0].state, "attached");
  assert.equal(s.statuses.at(-1), true);
  present = false;
  await s.w.RefreshClients();
  assert.equal(s.statuses.at(-1), false);
  s.controller.abort();
});

test("the reconnection switch leaves the first attach automatic and permits manual recovery", async () => {
  let attached = false, calls = 0;
  const s = setup(async command => {
    if (command === "engine_status") return { state: "ready" };
    if (command === "engine_clients")
      return [{ id: "123", pid: 123, name: "Roblox", state: attached ? "attached" : "detected" }];
    if (command === "engine_attach") {
      calls++;
      attached = true;
      return { attached: true };
    }
  });
  s.w.ExecutorPreferences.autoReconnect = false;
  await s.engine.started;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 1);
  attached = false;
  await s.w.RefreshClients();
  assert.equal(calls, 1);
  assert.equal(await s.w.AttachClient("123"), true);
  assert.equal(calls, 2);
  s.controller.abort();
});

test("ignores malformed client rows without breaking discovery", async () => {
  const s = setup(command => command === "engine_status" ? { state: "ready" } :
    [null, { id: "123", pid: 123, name: "Roblox", state: "attached" }]);
  await s.engine.started;
  assert.equal(s.statuses.at(-1), true);
  s.controller.abort();
});

test("auto execute sends files once per connected client and again after reconnection", async () => {
  let connected = true;
  const s = setup(async command => command === "engine_status" ? { state: "ready" } :
    command === "engine_clients" ? (connected ? [{ id: "123", pid: 123, state: "attached" }] : []) :
    command === "engine_auto_execute" ? ["startup.luau"] : { accepted: true }, true);
  await s.engine.started;
  await s.engine.refreshClients();
  assert.equal(s.requests.filter(([command]) => command === "engine_auto_execute").length, 1);
  connected = false;
  await s.engine.refreshClients();
  connected = true;
  await s.engine.refreshClients();
  assert.equal(s.requests.filter(([command]) => command === "engine_auto_execute").length, 2);
  s.controller.abort();
});
