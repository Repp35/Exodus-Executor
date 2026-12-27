import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../frontend/app/workspace/runtime.js", import.meta.url), "utf8");

function setup(invoke) {
  const calls = [], notifications = [], output = [];
  const controller = new AbortController();
  const w = {
    signal: controller.signal,
    SetClients(rows) { calls.push(rows); },
    SelectedClientIds: () => [101, 202],
    Notify(...args) { notifications.push(args); },
    Output: { append(...args) { output.push(args); } },
  };
  const ctx = vm.createContext({
    ExodusExecutor: {}, console, setInterval: () => 1, clearInterval() {},
    window: { __TAURI__: invoke ? { core: { invoke } } : undefined },
  });
  vm.runInContext(source, ctx);
  return { execute: ctx.ExodusExecutor.runtime(w, { active: () => ({ text: "print(1)" }) }), w, calls, notifications, output, controller };
}

test("sends the requested script to each selected PID and reports partial errors", async () => {
  const requests = [];
  const s = setup(async (command, args) => {
    if (command === "list_roblox_clients") return [{ id: 101, name: "Roblox" }];
    requests.push([command, args.pid, args.source]);
    if (args.pid === 202) throw new Error("Xeno indisponível");
  });
  await s.execute("print('saved')");
  assert.deepEqual(requests, [
    ["execute_roblox_script", 101, "print('saved')"],
    ["execute_roblox_script", 202, "print('saved')"],
  ]);
  assert.match(s.output[1][0], /PID 202:.*Xeno indisponível/);
  assert.equal(s.notifications.at(-1)[2], "warn");
  s.controller.abort();
});

test("does not dispatch an empty script or invoke without the native bridge", async () => {
  let executed = 0;
  const s = setup(async command => {
    if (command === "execute_roblox_script") executed++;
    return [];
  });
  await s.execute("   ");
  assert.equal(executed, 0);
  assert.equal(s.notifications[0][0], "Script vazio");
  s.controller.abort();
  const browser = setup(null);
  await browser.execute();
  assert.equal(browser.notifications[0][0], "Execução indisponível");
});
