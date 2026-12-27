(() => {
  const endpoint = "https://scriptblox.com/api/script/search";
  const maxResponseBytes = 4 * 1024 * 1024;
  const maxScriptBytes = 1024 * 1024;
  const encoder = new TextEncoder();

  async function readJson(response) {
    const size = Number(response.headers?.get("content-length"));
    if (size > maxResponseBytes) {
      await response.body?.cancel();
      throw new Error("Resposta do ScriptBlox muito grande");
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Resposta do ScriptBlox sem conteúdo");
    const decoder = new TextDecoder();
    let text = "", bytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > maxResponseBytes) {
          await reader.cancel();
          throw new Error("Resposta do ScriptBlox muito grande");
        }
        text += decoder.decode(value, { stream: true });
      }
      return JSON.parse(text + decoder.decode());
    } finally {
      reader.releaseLock();
    }
  }

  function normalize(items) {
    const seen = new Set();
    const results = [];
    for (const item of items) {
      if (!item || typeof item._id !== "string" || !item._id.trim() ||
          item._id.length > 200 || seen.has(item._id) ||
          typeof item.title !== "string" || !item.title.trim() ||
          typeof item.script !== "string" || !item.script.trim() ||
          item.script.length > maxScriptBytes || encoder.encode(item.script).byteLength > maxScriptBytes ||
          item.isPatched || item.scriptType !== "free") continue;
      seen.add(item._id);
      const title = item.title.replace(/[\\/:*?"<>|\x00-\x1f]/g, " ").trim().slice(0, 95);
      const name = ExodusExecutor.workspaceHelpers.scriptName(title) || "Script.luau";
      const game = typeof item.game?.name === "string" ? item.game.name.slice(0, 200) : "";
      let image = "";
      if (typeof item.image === "string" && item.image.trim() && item.image.length <= 2048) {
        try {
          const url = new URL(item.image, endpoint);
          if (url.protocol === "https:" && !url.username && !url.password) image = url.href;
        } catch { /* Invalid optional images do not discard the script. */ }
      }
      results.push({
        id: "scriptblox." + item._id, model: true, name, text: item.script,
        game, image, desc: game || "Script da comunidade", origin: "ScriptBlox", icon: "file-code-2",
      });
      if (results.length === 20) break;
    }
    return results;
  }

  ExodusExecutor.searchScriptBlox = async (query, { signal, fetcher = fetch, timeoutMs = 10000 } = {}) => {
    const q = typeof query === "string" ? query.trim().slice(0, 100) : "";
    if (q.length < 2) return [];
    signal?.throwIfAborted();
    const controller = new AbortController();
    const cancel = () => controller.abort(signal.reason);
    signal?.addEventListener("abort", cancel, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    try {
      const url = new URL(endpoint);
      url.search = new URLSearchParams({ q, max: "20", mode: "free", patched: "0" });
      const response = await fetcher(url.toString(), { signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`ScriptBlox respondeu HTTP ${response.status}`);
      }
      const data = await readJson(response);
      controller.signal.throwIfAborted();
      if (!Array.isArray(data?.result?.scripts)) throw new Error("Resposta inválida do ScriptBlox");
      return normalize(data.result.scripts);
    } catch (error) {
      if (timedOut) throw new Error("Tempo limite da busca no ScriptBlox excedido");
      throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  };
})();
