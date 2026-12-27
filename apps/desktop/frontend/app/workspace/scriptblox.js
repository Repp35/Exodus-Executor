(() => {
  ExodusExecutor.searchScriptBlox = async (query, { signal, fetcher = fetch } = {}) => {
    const q = String(query).trim().slice(0, 100);
    if (q.length < 2) return [];
    const url = new URL("https://scriptblox.com/api/script/search");
    url.search = new URLSearchParams({ q, max: "20", mode: "free", patched: "0" });
    const response = await fetcher(url.toString(), { signal });
    if (!response.ok) throw new Error(`ScriptBlox respondeu HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data?.result?.scripts)) throw new Error("Resposta inválida do ScriptBlox");
    return data.result.scripts
      .filter(item => item && typeof item._id === "string" &&
        typeof item.title === "string" && typeof item.script === "string" &&
        !item.isPatched && item.scriptType !== "paid")
      .slice(0, 20)
      .map(item => ({
        id: "scriptblox." + item._id,
        model: true,
        name: item.title.slice(0, 100) + ".luau",
        text: item.script,
        game: typeof item.game?.name === "string" ? item.game.name : "",
        image: typeof item.image === "string" && item.image.startsWith("https://") ? item.image : "",
        desc: item.game?.name || "Script da comunidade",
        origin: "ScriptBlox",
        icon: "file-code-2",
      }));
  };
})();
