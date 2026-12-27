(({ el, icon, button }, { workspaceHelpers: { input, match } }) => {
  ExodusExecutor.savedPage = (w, saved, f, execute) => {
    const savedTop = el("div", "listTop", saved.Element),
      sq = input(savedTop, "Buscar nos scripts salvos", "script-search");
    button(
      savedTop,
      "Novo script",
      "plus",
      () => f.create(),
      "btn primary",
      "Novo script",
    );
    const list = el("div", "savedList stack", saved.Element);
    let limit = 60, filterTimer;
    sq.oninput = () => {
      clearTimeout(filterTimer);
      filterTimer = setTimeout(() => { limit = 60; drawList(true); }, 100);
    };
    w.signal.addEventListener("abort", () => clearTimeout(filterTimer));
    function handleDrag(handle, row, item) {
      let start, over;
      handle.onpointerdown = (e) => {
        if (e.button) return;
        handle.setPointerCapture(e.pointerId);
        start = e.pointerId;
        row.classList.add("moving");
      };
      handle.onpointermove = (e) => {
        if (start !== e.pointerId) return;
        const zone = saved.Element.getBoundingClientRect();
        if (e.clientY < zone.top + 60) saved.Element.scrollTop -= 12;
        if (e.clientY > zone.bottom - 24) saved.Element.scrollTop += 12;
        const target = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest(".savedRow");
        if (!target) return;
        over?.classList.remove("target");
        over = target;
        over.classList.add("target");
      };
      handle.onlostpointercapture = () => {
        row.classList.remove("moving");
        over?.classList.remove("target");
        start = undefined;
        over = null;
      };
      handle.onpointerup = (e) => {
        if (start === e.pointerId && over) f.move(item, over.item);
      };
      handle.onkeydown = (e) => {
        if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        const ref =
          e.key === "ArrowUp"
            ? row.previousElementSibling
            : row.nextElementSibling;
        if (ref?.item) {
          f.move(item, ref.item);
          [...list.children]
            .find((n) => n.item === item)
            ?.querySelector("button")
            .focus();
        }
      };
    }
    function drawList(animate = false) {
      list.replaceChildren();
      const items = f.db.saved.filter(t => match(t, sq.value));
      for (const t of items.slice(0, limit)) {
        const row = el("div", "savedRow card", list);
        row.item = t;
        const grip = button(
          row,
          "Reordenar com arraste ou setas",
          "grip-vertical",
          null,
          "plain handle",
        );
        handleDrag(grip, row, t);
        const name = button(
          row,
          t.name,
          t.image ? null : "file-code-2",
          () => f.open(t),
          "savedName",
          t.name,
        );
        if (t.image) {
          const img = el("img", "savedCover");
          img.alt = "";
          img.loading = "lazy";
          img.decoding = "async";
          img.referrerPolicy = "no-referrer";
          img.onerror = () => img.remove();
          img.src = t.image;
          name.prepend(img);
        }
        button(row, "Copiar", "copy", () => f.copy(t), "plain");
        button(row, "Editar conteúdo", "pencil", () => f.open(t), "plain");
        button(
          row,
          "Renomear",
          null,
          () => f.rename(t),
          "plain rename",
          "Renomear",
        );
        button(row, "Executar", "play", () => execute(t.text), "plain");
        const more = button(
          row,
          "Mais ações",
          "ellipsis",
          () =>
            w.Menu(more, [
              ["Editar nome, foto e conteúdo", () => f.create(t, true), "edit"],
              ["Salvar cópia", () => f.create(t), "save"],
              ["Salvar como arquivo", () => f.exportText(t), "download"],
              ["Limpar conteúdo", () => f.clear(t), "eraser"],
              ["Excluir script", () => f.erase(t), "trash-2"],
            ]),
          "plain",
        );
      }
      if (items.length > limit)
        button(list, "Mostrar mais scripts", null, () => {
          limit += 60;
          drawList();
        }, "btn loadMore", "Mostrar mais (" + (items.length - limit) + ")");
      if (animate) w.Motion.enterItems(list.querySelectorAll(".savedRow"));
      if (!list.children.length) {
        const empty = el("div", "empty", list);
        icon(empty, "folder-open");
        el(
          "b",
          "",
          empty,
          sq.value ? "Nenhum resultado" : "Nenhum script salvo",
        );
        if (!sq.value)
          button(
            empty,
            "Abrir arquivo",
            "folder",
            f.importText,
            "btn",
            "Abrir arquivo",
          );
      }
    }
    saved.OnShow = () => drawList();
    return drawList;
  };
})(ExodusCore, ExodusExecutor);
