import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

const source = readFileSync(new URL("../frontend/app/engine.js", import.meta.url), "utf8");

function bridge(nativeInvoke) {
  const ctx = vm.createContext({
    ExodusExecutor: {},
    window: nativeInvoke ? { __TAURI__: { core: { invoke: nativeInvoke } } } : {},
  });
  vm.runInContext(source, ctx);
  return ctx.ExodusExecutor.engine;
}

test("web preview does not claim execution", async () => {
  const engine = bridge();
  assert.equal((await engine.status()).connected, false);
  assert.equal((await engine.execute("print('ok')")).accepted, false);
  assert.equal((await engine.clients()).length, 0);
});

test("native bridge forwards source and selected client ids", async () => {
  const calls = [];
  const engine = bridge(async (command, args) => {
    calls.push({ command, args });
    return command === "engine_clients" ? [] : { accepted: false };
  });
  await engine.status();
  await engine.clients();
  await engine.execute("print('teste')", [123, "456"]);
  assert.deepEqual(calls.map(({ command }) => command), [
    "engine_status", "engine_clients", "engine_execute",
  ]);
  assert.equal(calls[2].args.source, "print('teste')");
  assert.deepEqual(Array.from(calls[2].args.clients), ["123", "456"]);
});
