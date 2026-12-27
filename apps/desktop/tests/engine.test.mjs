import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../frontend/app/workspace/engine.js", import.meta.url), "utf8");

function setup(invoke) {
  const requests = [], notices = [], output = [], rows = [];
  const controller = new AbortController();
  const w = {
    signal: controller.signal,
    SetClients: value => rows.push(value),
    SelectedClientIds: () => ["client-1"],
    Notify: (...args) => notices.push(args),
    Output: { append: (...args) => output.push(args) },
  };
  const context = vm.createContext({
    ExodusExecutor: {}, window: {}, setInterval: () => 1, clearInterval() {},
  });
  vm.runInContext(source, context);
  const engine = context.ExodusExecutor.engine(w, { active: () => ({ text: "print('aba')" }) },
    async (command, args) => { requests.push([command, args]); return invoke(command, args); });
  return { engine, w, controller, requests, notices, output, rows };
}

test("refuses execution when the version profile is unavailable", async () => {
  const s = setup(async command => command === "engine_status" ? { state: "unavailable" } : []);
  await s.engine.execute("print('outro')");
  assert.deepEqual(s.requests.map(([command]) => command),
    ["engine_status", "engine_clients"]);
  assert.equal(s.notices[0][0], "Execução indisponível");
  s.controller.abort();
});

test("a ready driver receives the chosen script and selected client", async () => {
  const s = setup(async command => command === "engine_status" ? { state: "ready" } :
    command === "engine_clients" ? [{ id: "client-1", name: "Roblox" }] : undefined);
  await s.engine.started;
  await s.engine.execute("print('script salvo')");
  const [command, args] = s.requests.at(-1);
  assert.equal(command, "engine_execute");
  assert.equal(args.source, "print('script salvo')");
  assert.deepEqual(Array.from(args.clientIds), ["client-1"]);
  assert.equal(s.rows.length, 2);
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
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}

test("double click during startup sends only once", async () => {
  const status = deferred();
  const s = setup(command => command === "engine_status" ? status.promise : []);
  const first = s.engine.execute("print(1)");
  const second = s.engine.execute("print(2)");
  status.resolve({ state: "ready" });
  await Promise.all([first, second]);
  const executions = s.requests.filter(([command]) => command === "engine_execute");
  assert.equal(executions.length, 1);
  assert.equal(executions[0][1].source, "print(1)");
  s.controller.abort();
});

test("closing during startup prevents execution and late UI updates", async () => {
  const status = deferred();
  const s = setup(() => status.promise);
  const execution = s.engine.execute();
  s.controller.abort();
  status.resolve({ state: "ready" });
  await execution;
  assert.deepEqual(s.requests.map(([command]) => command), ["engine_status"]);
  assert.equal(s.rows.length, 0);
  assert.equal(s.notices.length, 0);
});

test("concurrent refresh callers wait for the same client result", async () => {
  const clients = deferred();
  let pending = false;
  const s = setup(command => command === "engine_status" ? { state: "ready" } :
    pending ? clients.promise : []);
  await s.engine.started;
  pending = true;
  const first = s.engine.refreshClients();
  const second = s.engine.refreshClients();
  assert.equal(first, second);
  clients.resolve([{ id: "client-1", name: "Roblox" }]);
  await second;
  assert.equal(s.rows.at(-1)[0].id, "client-1");
  s.controller.abort();
});

test("readiness is rechecked before a later execution", async () => {
  let ready = true;
  const s = setup(command => command === "engine_status" ?
    { state: ready ? "ready" : "unavailable" } : []);
  await s.engine.started;
  ready = false;
  await s.engine.execute();
  assert.equal(s.requests.some(([command]) => command === "engine_execute"), false);
  assert.equal(s.notices.at(-1)[0], "Execução indisponível");
  s.controller.abort();
});

test("validation failure releases the execution lock", async () => {
  const s = setup(command => command === "engine_status" ? { state: "ready" } : []);
  await s.engine.execute(" ");
  await s.engine.execute("print(1)");
  assert.equal(s.requests.filter(([command]) => command === "engine_execute").length, 1);
  s.controller.abort();
});

test("closing while sending suppresses late success notifications", async () => {
  const sent = deferred();
  const entered = deferred();
  const s = setup(command => {
    if (command === "engine_status") return { state: "ready" };
    if (command === "engine_clients") return [];
    entered.resolve();
    return sent.promise;
  });
  const execution = s.engine.execute();
  await entered.promise;
  s.controller.abort();
  sent.resolve();
  await execution;
  assert.equal(s.notices.length, 0);
  assert.equal(s.output.length, 0);
});
