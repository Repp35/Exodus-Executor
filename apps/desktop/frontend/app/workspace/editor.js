(({ el, icon, button }, { workspaceHelpers: { input, match } }) => {
  ExodusExecutor.editorPage = (w, exec, f) => {
    const main = exec.Element;
    main.classList.add("workspace");
    const panes = el("div", "panes", main),
      left = el("div", "leftPane", panes),
      aside = el("aside", "explorer", panes);
    const strip = el("div", "strip", left),
      tabs = el("div", "files", strip);
    button(
      strip,
      "Novo script (Ctrl+N)",
      "plus",
      () => f.create(),
      "plain",
    ).id = "tab-plus";
    const editor = el("div", "editor", left),
      status = el("div", "editorStatus", left);
    icon(status, "code-xml");
    el("span", "", status, "Luau");
    const pos = el("span", "pos", status);
    const head = el("div", "explorerHead", aside);
    el("h3", "", head, "Explorador");
    button(
      head,
      "Recolher explorador",
      "panel-right",
      () => setExplorer(false),
      "plain",
    );
    const explorer = w.Bind(
      "explorer",
      { Default: true, Config: false },
      aside,
      (v, init) => {
        if (init) aside.hidden = !v;
        else w.Motion.reveal(aside, v, null, 0.98);
        panes.classList.toggle("expanded", v);
      },
      Boolean,
    );
    let compact = false,
      overlay = false;
    const reflow = () => {
      const small = w.Root.clientWidth <= 660;
      if (compact !== small) {
        compact = small;
        overlay = false;
      }
      aside.hidden = compact ? !overlay : !explorer.Value;
    };
    const observer = new ResizeObserver(reflow);
    observer.observe(w.Root);
    w.signal.addEventListener("abort", () => observer.disconnect());
    reflow();
    function setExplorer(v) {
      if (!compact) explorer.SetValue(v);
      else {
        overlay = v;
        w.Motion.reveal(aside, v, null, 0.98);
      }
    }
    function choose(t) {
      f.open(t);
      if (compact) setExplorer(false);
    }
    const filter = input(aside, "Filtrar arquivos", "explorer-filter"),
      tree = el("div", "tree", aside);
    filter.oninput = drawTree;
    function drawTree() {
      const scroll = tree.scrollTop;
      for (const [title, items, id] of [
        ["Salvos", f.db.saved, "saved"],
        ["Modelos", f.templates, "models"],
      ]) {
        let state = w.Options["tree." + id];
        if (!state) {
          const section = el("div", "treeSection", tree),
            heading = button(
              section,
              title,
              "chevron",
              null,
              "treeHeading",
              title,
            );
          const rows = el("div", "treeItems", section);
          state = w.Bind(
            "tree." + id,
            { Default: true, Config: false },
            heading,
            (v, init) => {
              heading.setAttribute("aria-expanded", v);
              w.Motion.fold(rows, heading.firstChild, v, init);
            },
            Boolean,
          );
          heading.onclick = () => state.SetValue(!state.Value);
          state.count = el("span", "count", heading);
          state.rows = rows;
        }
        const rows = state.rows;
        rows.replaceChildren();
        const matches = items.filter((t) => match(t, filter.value));
        state.count.textContent = matches.length;
        for (const t of matches) {
          const selected = [f.active().source, f.active().saved].includes(t.id);
          button(
            rows,
            t.name,
            "file-code-2",
            () => choose(t),
            "treeRow " + (selected ? "current" : ""),
            t.name,
          );
        }
        if (!matches.length)
          el(
            "div",
            "treeEmpty",
            rows,
            filter.value ? "Sem resultados" : "Nenhum salvo",
          );
      }
      tree.scrollTop = scroll;
    }
    function tabMenu(anchor, t) {
      w.Menu(anchor, [
        ["Renomear", () => f.rename(t), "pencil"],
        ["Salvar", () => f.save(t), "save"],
        ["Exportar arquivo", () => f.exportText(t), "download"],
        [
          "Limpar conteúdo",
          () => {
            f.select(t);
            f.clear();
          },
          "eraser",
        ],
        ["Fechar aba", () => f.close(t), "x"],
      ]);
    }
    function drawTabs() {
      tabs.replaceChildren();
      for (const t of f.db.tabs) {
        const n = el(
          "div",
          "fileTab " + (f.active() === t ? "current" : ""),
          tabs,
        );
        const b = button(
          n,
          t.name,
          "file-code-2",
          () => {
            if (t !== f.active()) f.select(t);
          },
          "fileName",
          t.name,
        );
        b.ondblclick = () => f.rename(t);
        b.oncontextmenu = (e) => {
          e.preventDefault();
          tabMenu(b, t);
        };
        n.classList.toggle("dirty", f.dirty(t));
        button(n, "Fechar " + t.name, "x", () => f.close(t), "plain closeFile");
      }
      if (!main.hidden)
        tabs
          .querySelector(".current")
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    f.mount(
      editor,
      (row, col) => (pos.textContent = "Ln " + row + "   Col " + col),
      (t) =>
        tabs.querySelector(".current")?.classList.toggle("dirty", f.dirty(t)),
    );
    exec.OnShow = () => {
      requestAnimationFrame(() =>
        tabs
          .querySelector(".current")
          ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
      );
    };
    tabs.addEventListener("wheel", (e) => {
      if (e.deltaY && tabs.scrollWidth > tabs.clientWidth) {
        e.preventDefault();
        tabs.scrollLeft += e.deltaY;
      }
    }, { passive: false });
    return {
      head,
      refresh() { drawTabs(); drawTree(); },
      toggleExplorer() { setExplorer(compact ? !overlay : !explorer.Value); },
      closeExplorer() {
        if (!compact || !overlay) return false;
        setExplorer(false);
        return true;
      }
    };
  };
})(ExodusCore, ExodusExecutor);
