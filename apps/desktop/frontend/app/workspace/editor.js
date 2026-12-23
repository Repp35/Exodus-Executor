(({ el, icon, button }, { workspaceHelpers: { input, match } }) => {
  ExodusExecutor.editorPage = (w, exec, f) => {
    const main = exec.Element;
    main.classList.add("workspace");
    const panes = el("div", "panes", main),
      left = el("div", "leftPane", panes),
      aside = el("aside", "explorer", panes);
    const strip = el("div", "strip", left),
      tabs = el("div", "files", strip);
    const tabPicker = button(strip, "Abas abertas", "files", () => {
      let selected;
      w.Dialog({
        Title: "Abas abertas",
        Ok: null,
        Cancel: "Fechar",
        Build(d, close) {
          const field = input(d, "Buscar aba", "open-tab-search");
          const list = el("div", "openTabList", d);
          function draw() {
            list.replaceChildren();
            const q = field.value.trim().toLocaleLowerCase();
            for (const tab of f.db.tabs.filter(t => t.name.toLocaleLowerCase().includes(q))) {
              const row = button(list, tab.name, "file-code-2", () => {
                selected = tab;
                close(true);
              }, "treeRow " + (tab === f.active() ? "current" : ""), tab.name + (f.dirty(tab) ? " •" : ""));
              row.setAttribute("aria-pressed", String(tab === f.active()));
            }
            if (!list.children.length) el("div", "treeEmpty", list, "Nenhuma aba encontrada");
          }
          field.oninput = draw;
          draw();
        },
        Callback: () => f.select(selected),
      });
    }, "plain tabsPicker");
    button(
      strip,
      "Novo script (Ctrl+N)",
      "plus",
      f.newTab,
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
      const small = getComputedStyle(aside).position === "absolute";
      if (compact !== small) {
        compact = small;
        overlay = false;
      }
      const hidden = compact ? !overlay : !explorer.Value;
      if (aside.hidden !== hidden) aside.hidden = hidden;
    };
    const observer = new ResizeObserver(reflow);
    observer.observe(panes);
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
    const limits = { saved: 100, models: 100 };
    filter.oninput = () => { limits.saved = limits.models = 100; drawTree(); };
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
        const matches = items.filter((t) => match(t, filter.value));
        const visible = matches.slice(0, limits[id]);
        const signature = JSON.stringify([matches.length, visible.map(t => [t.id, t.name]), filter.value]);
        if (state.signature === signature) {
          for (const row of rows.querySelectorAll("[data-script-id]"))
            row.classList.toggle("current", [f.active().source, f.active().saved].includes(row.dataset.scriptId));
          continue;
        }
        state.signature = signature;
        rows.replaceChildren();
        state.count.textContent = matches.length;
        for (const t of visible) {
          const selected = [f.active().source, f.active().saved].includes(t.id);
          button(
            rows,
            t.name,
            "file-code-2",
            () => choose(t),
            "treeRow " + (selected ? "current" : ""),
            t.name,
          ).dataset.scriptId = t.id;
        }
        if (matches.length > limits[id])
          button(rows, "Mostrar mais arquivos", null, () => { limits[id] += 100; drawTree(); }, "treeRow", "Mostrar mais (" + (matches.length - limits[id]) + ")");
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
    const tabNodes = new Map();
    function drawTabs() {
      ExodusCore.label(tabPicker, "Abas abertas (" + f.db.tabs.length + ")");
      tabPicker.hidden = f.db.tabs.length < 2;
      const live = new Set(f.db.tabs.map(t => t.id));
      for (const [id, n] of tabNodes) if (!live.has(id)) {
        n.remove();
        tabNodes.delete(id);
      }
      f.db.tabs.forEach((t, index) => {
        let n = tabNodes.get(t.id);
        if (!n) {
          n = el("div", "fileTab", tabs);
          n.dataset.fileId = t.id;
          const b = button(n, t.name, "file-code-2", () => f.select(t), "fileName", t.name);
          b.ondblclick = () => f.rename(t);
          b.oncontextmenu = e => { e.preventDefault(); tabMenu(b, t); };
          n.onauxclick = e => { if (e.button === 1) { e.preventDefault(); f.close(t); } };
          n.closeButton = button(n, "Fechar " + t.name, "x", () => f.close(t), "plain closeFile");
          n.nameButton = b;
          tabNodes.set(t.id, n);
          w.Motion.enterItems([n]);
        }
        if (tabs.children[index] !== n) tabs.insertBefore(n, tabs.children[index] || null);
        if (n.nameButton.lastChild.textContent !== t.name) n.nameButton.lastChild.textContent = t.name;
        ExodusCore.label(n.nameButton, t.name);
        ExodusCore.label(n.closeButton, "Fechar " + t.name);
        n.classList.toggle("current", f.active() === t);
        n.nameButton.setAttribute("aria-pressed", String(f.active() === t));
        n.classList.toggle("dirty", f.dirty(t));
      });
      if (!main.hidden)
        tabs.querySelector(".current")?.scrollIntoView({ block: "nearest", inline: "nearest" });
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
