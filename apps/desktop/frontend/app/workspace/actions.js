(() => {
  ExodusExecutor.workspaceActions = (w, f, editor, execute) => {
    const foot = (
      Title,
      Icon,
      Callback,
      Right = false,
      Text = "",
      Class = "",
    ) => w.AddFooterButton({ Title, Icon, Callback, Right, Text, Class });
    foot("Abrir arquivo (Ctrl+O)", "folder", f.importText);
    foot("Salvar script (Ctrl+S)", "save", () => f.save());
    foot("Limpar conteúdo", "eraser", () => {
      w.SelectTab("executor");
      f.clear();
    });
    foot("Scripts salvos", "commands", () => w.SelectTab("scripts"), true);
    foot(
      "Explorador",
      "panel-right",
      () => {
        w.SelectTab("executor");
        editor.toggleExplorer();
      },
      true,
    );
    foot("Clientes", "link", () => w.ShowClients(), true);
    foot("Executar", "play", () => execute(), true, "Executar", "execute").id = "play";
    document.addEventListener(
      "keydown",
      (e) => {
        if (w.closing || e.isComposing) return;
        const opt = w.Options;
        const plain = !(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey);
        if (plain && e.code === opt.keyMin?.Value && !w.NativeHotkey) {
          e.preventDefault();
          if (!e.repeat) w.Minimized ? w.Restore() : w.Minimize();
          return;
        }
        if (w.Modal || w.Minimized) return;
        if (plain && e.code === "Escape") {
          if (!editor.closeExplorer()) f.closeSearch();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && !e.altKey) {
          const fn = {
            KeyS: () => (e.shiftKey ? f.exportText() : f.save()),
            KeyO: !e.shiftKey && f.importText,
            KeyN: !e.shiftKey && f.newTab,
            KeyW: !e.shiftKey && (() => f.close(f.active())),
            KeyF: !e.shiftKey && (() => {
              const field = w.Active === "scripts" ? "#script-search" : w.Active === "search" ? "#catalog-search" : null;
              if (field) w.Root.querySelector(field)?.focus();
              else f.searchEditor(false);
            }),
            KeyH: !e.shiftKey && (() => f.searchEditor(true)),
            Tab: () => {
              w.SelectTab("executor");
              f.switchTab(e.shiftKey ? -1 : 1);
            },
          }[e.code];
          if (fn) {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!e.repeat || e.code === "Tab") fn();
            return;
          }
        }
        if (plain && e.code === "F2") {
          const item =
            w.Active === "executor"
              ? f.active()
              : w.Active === "scripts"
                ? e.target.closest(".savedRow")?.item
                : null;
          if (item) {
            e.preventDefault();
            if (!e.repeat) f.rename(item);
          }
        }
        if (plain && e.code === opt.keyExec?.Value) {
          e.preventDefault();
          if (!e.repeat) execute();
        }
      },
      { signal: w.signal, capture: true },
    );
  };
})();
