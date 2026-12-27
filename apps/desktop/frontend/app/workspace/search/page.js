(({ el, icon, button }, { workspaceHelpers: { input, match } }) => {
  ExodusExecutor.searchPage = (w, search, f, execute) => {
    const searchTop = el("div", "listTop", search.Element),
      query = input(
        searchTop,
        "Pesquisar por nome ou conteúdo",
        "catalog-search",
      );
    const count = el("span", "resultCount", searchTop);
    const onlineState = el("span", "onlineState", searchTop);
    onlineState.setAttribute("role", "status");
    onlineState.setAttribute("aria-live", "polite");
    const grid = el("div", "catalogGrid", search.Element);
    let extra = [], online = [], limit = 60, filterTimer, onlineTimer, request;
    let sequence = 0;
    w.SetCatalog = (items) => {
      extra = Array.isArray(items)
        ? items
            .filter(
              (t) =>
                t && typeof t.name === "string" && typeof t.text === "string",
            )
            .map((t, i) => ({
              id: "external." + i + "." + t.name,
              model: true,
              name: t.name,
              text: t.text,
              game: t.game,
              image: t.image || t.thumbnail,
              desc: t.description || t.game,
              origin: t.origin || "Catálogo",
              icon: "file-code-2",
            }))
        : [];
      limit = 60;
      if (!search.Element.hidden) drawGrid();
    };
    function drawGrid(animate = false) {
      grid.replaceChildren();
      const items = [
        ...[...f.db.saved, ...f.templates, ...extra].filter((t) => match(t, query.value)),
        ...online,
      ];
      count.textContent =
        items.length + " " + (items.length === 1 ? "resultado" : "resultados");
      for (const t of items.slice(0, limit)) {
        const n = el("div", "catalogCard", grid);
        const open = button(
          n,
          "Abrir " + t.name,
          null,
          () => f.open(t),
          "preview",
        );
        const cover = el("div", "cover", open);
        const fallback = () => icon(cover, t.icon || "file-code-2");
        if (
          typeof t.image === "string" &&
          /^(https:\/\/|app\/assets\/|executor\/assets\/|assets\/|data:image\/(jpeg|webp|png);base64,)/i.test(
            t.image,
          )
        ) {
          const photo = el("img", "photo", cover);
          photo.alt = "";
          photo.loading = "lazy";
          photo.decoding = "async";
          photo.referrerPolicy = "no-referrer";
          photo.onerror = () => {
            photo.remove();
            fallback();
          };
          photo.src = t.image;
        } else fallback();
        const details = el("div", "details", open);
        el("b", "", details, t.name.replace(/\.(lua|luau|txt)$/i, "")).title =
          t.name;
        el("span", "desc", details, t.desc || t.text.slice(0, 250).split("\n")[0] || "Vazio");
        el(
          "small",
          "",
          details,
          t.origin || (t.model ? "Modelo local" : "Salvo"),
        );
        const tools = el("div", "scriptTools", n);
        button(tools, "Copiar", "copy", () => f.copy(t), "plain");
        button(tools, "Salvar script", "save", () => f.create(t), "plain");
        button(
          tools,
          "Salvar como arquivo",
          "download",
          () => f.exportText(t),
          "plain",
        );
        button(tools, "Abrir no editor", "code-xml", () => f.open(t), "plain");
        button(tools, "Executar", "play", () => execute(t.text), "plain playCover");
      }
      if (items.length > limit)
        button(grid, "Mostrar mais resultados", null, () => { limit += 60; drawGrid(); }, "btn loadMore", "Mostrar mais (" + (items.length - limit) + ")");
      if (animate) w.Motion.enterItems(grid.querySelectorAll(".catalogCard"));
      if (!items.length) el("div", "empty", grid, "Nenhum resultado");
    }
    async function searchOnline(value, current) {
      if (current !== sequence || w.signal.aborted) return;
      request = new AbortController();
      onlineState.textContent = "Buscando no ScriptBlox…";
      try {
        const results = await ExodusExecutor.searchScriptBlox(value, { signal: request.signal });
        if (current !== sequence || w.signal.aborted) return;
        online = results;
        onlineState.textContent = results.length ? "ScriptBlox" : "Sem resultados no ScriptBlox";
      } catch (error) {
        if (current !== sequence || w.signal.aborted) return;
        online = [];
        onlineState.textContent = "Busca online indisponível";
        console.warn("[Exodus] ScriptBlox:", error);
      }
      drawGrid(true);
    }
    query.oninput = () => {
      if (w.signal.aborted) return;
      clearTimeout(filterTimer);
      clearTimeout(onlineTimer);
      request?.abort();
      const current = ++sequence;
      online = [];
      const value = query.value.trim();
      onlineState.textContent = value.length >= 2 ? "Aguardando busca online…" : "";
      filterTimer = setTimeout(() => { limit = 60; drawGrid(true); }, 100);
      if (value.length >= 2)
        onlineTimer = setTimeout(() => searchOnline(value, current), 350);
    };
    w.signal.addEventListener("abort", () => {
      clearTimeout(filterTimer);
      clearTimeout(onlineTimer);
      request?.abort();
    }, { once: true });
    search.OnShow = () => { drawGrid(); query.focus({ preventScroll: true }); };
    return drawGrid;
  };
})(ExodusCore, ExodusExecutor);
