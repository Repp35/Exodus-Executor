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
    ["engine_status", "engine_clients", "engine_status", "engine_clients"]);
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
