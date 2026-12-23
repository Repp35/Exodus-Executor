(({ el, icon, button }, { workspaceHelpers: { input, match } }) => {
  ExodusExecutor.searchPage = (w, search, f, execute) => {
    const searchTop = el("div", "listTop", search.Element),
      query = input(
        searchTop,
        "Pesquisar por nome ou conteúdo",
        "catalog-search",
      );
    const count = el("span", "resultCount", searchTop);
    const grid = el("div", "catalogGrid", search.Element);
    let extra = [];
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
      drawGrid();
    };
    function drawGrid() {
      grid.replaceChildren();
      const items = [...f.db.saved, ...f.templates, ...extra].filter((t) =>
        match(t, query.value),
      );
      count.textContent =
        items.length + " " + (items.length === 1 ? "resultado" : "resultados");
      for (const t of items) {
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
          /^(https:\/\/|executor\/assets\/|assets\/|data:image\/(jpeg|webp|png);base64,)/i.test(
            t.image,
          )
        ) {
          const photo = el("img", "photo", cover);
          photo.alt = "";
          photo.loading = "lazy";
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
        el("span", "desc", details, t.desc || t.text.split("\n")[0] || "Vazio");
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
        button(tools, "Executar", "play", execute, "plain playCover");
      }
      if (!items.length) el("div", "empty", grid, "Nenhum resultado");
    }
    query.oninput = drawGrid;
    search.OnShow = () => { drawGrid(); query.focus({ preventScroll: true }); };
    return drawGrid;
  };
})(ExodusCore, ExodusExecutor);
