import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = vm.createContext({
  ExodusExecutor: {}, ExodusCore: {}, URL, URLSearchParams,
  TextEncoder, TextDecoder, AbortController, setTimeout, clearTimeout,
});
for (const file of ["shared.js", "search/provider.js"])
  vm.runInContext(readFileSync(new URL("../frontend/app/workspace/" + file, import.meta.url), "utf8"), context);
const search = context.ExodusExecutor.searchScriptBlox;
const item = (overrides = {}) => ({ _id: "a", title: "Example", script: "print(1)", scriptType: "free", isPatched: false, ...overrides });
const response = scripts => Response.json({ result: { scripts } });

test("requests free, unpatched scripts without credentials and maps source text", async () => {
  let requested;
  const results = await search(" blox fruits ", { fetcher: async (url, options) => {
    requested = new URL(url);
    assert.equal(options.credentials, "omit");
    return response([item({ game: { name: "Blox Fruits" } }), item({ _id: "b", scriptType: "paid" }), item({ _id: "c", isPatched: true })]);
  } });
  assert.equal(requested.hostname, "scriptblox.com");
  assert.equal(requested.searchParams.get("q"), "blox fruits");
  assert.equal(requested.searchParams.get("patched"), "0");
  assert.equal(results.length, 1);
  assert.equal(results[0].text, "print(1)");
  assert.equal(results[0].origin, "ScriptBlox");
});

test("skips short or invalid queries and rejects invalid envelopes and HTTP failures", async () => {
  for (const query of ["x", " ", undefined, null, {}])
    assert.equal((await search(query, { fetcher: () => assert.fail("unexpected fetch") })).length, 0);
  await assert.rejects(search("test", { fetcher: async () => Response.json({}) }), /inválida/);
  await assert.rejects(search("test", { fetcher: async () => new Response("", { status: 429 }) }), /HTTP 429/);
});

test("normalizes names and images, deduplicates and discards unsafe or oversized records", async () => {
  const results = await search("test", { fetcher: async () => response([
    null, {}, item({ _id: "" }), item({ title: " " }), item({ script: " " }),
    item({ scriptType: undefined }), item({ script: "é".repeat(524289) }),
    item({ title: "CON", image: "javascript:alert(1)", game: { name: {} } }),
    item({ title: "Duplicate" }), item({ _id: "b", title: "Code.lua", image: "/images/a.png" }),
    item({ _id: "c", title: "a/b:c", image: "https://user:secret@example.com/a.png" }),
  ]) });
  assert.equal(results.length, 3);
  assert.equal(results[0].name, "Script.luau");
  assert.equal(results[0].image, "");
  assert.equal(results[0].desc, "Script da comunidade");
  assert.equal(results[1].name, "Code.lua");
  assert.equal(results[1].image, "https://scriptblox.com/images/a.png");
  assert.equal(results[2].name, "a b c.luau");
  assert.equal(results[2].image, "");
});

test("caps results and query length", async () => {
  const results = await search("a".repeat(200), { fetcher: async url => {
    assert.equal(new URL(url).searchParams.get("q").length, 100);
    return response(Array.from({ length: 30 }, (_, i) => item({ _id: String(i) })));
  } });
  assert.equal(results.length, 20);
});

test("cancels at the response byte limit even without content-length", async () => {
  let cancelled = false;
  const body = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(1024 * 1024)); },
    cancel() { cancelled = true; },
  });
  await assert.rejects(search("test", { fetcher: async () => new Response(body) }), /muito grande/);
  assert.equal(cancelled, true);
});

test("honors cancellation and timeout, including while reading the body", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(search("test", { signal: controller.signal, fetcher: () => assert.fail("unexpected fetch") }), { name: "AbortError" });
  const stalled = async (_url, { signal }) => new Response(new ReadableStream({
    start(stream) { signal.addEventListener("abort", () => stream.error(signal.reason), { once: true }); },
  }));
  await assert.rejects(search("test", { fetcher: stalled, timeoutMs: 5 }), /Tempo limite/);
  const active = new AbortController();
  const pending = search("test", { fetcher: stalled, signal: active.signal });
  active.abort();
  await assert.rejects(pending, { name: "AbortError" });
});
