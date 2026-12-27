(() => {
  ExodusExecutor.workspace = async (w, exec, saved, search) => {
    const execute = async (item) => {
      const current = item && typeof item.text === "string" ? item : w.Files.active();
      const source = current?.text || "";
      if (!source.trim()) {
        w.Notify("Script vazio", "Digite um script antes de executar.", "warn");
        return;
      }
      try {
        const result = await ExodusExecutor.engine.execute(
          source,
          w.SelectedClientIds?.() || [],
        );
        const success = result?.accepted === true;
        const message = result?.message || (success ? "Solicitação aceita." : "Motor indisponível.");
        w.Output?.append(message, success ? "success" : "warn");
        w.Notify(success ? "Solicitação enviada" : "Execução indisponível", message, success ? "success" : "warn");
      } catch (error) {
        const message = String(error);
        w.Output?.append(message, "error");
        w.Notify("Erro no motor", message, "error");
      }
    };
    let refresh = () => {};
    const f = (w.Files = await ExodusExecutor.files(w, () => refresh()));
    const editor = ExodusExecutor.editorPage(w, exec, f);
    const drawList = ExodusExecutor.savedPage(w, saved, f, execute);
    const drawGrid = ExodusExecutor.searchPage(w, search, f, execute);
    refresh = () => {
      editor.refresh();
      if (w.Active === "scripts") drawList();
      if (w.Active === "search") drawGrid();
    };
    ExodusExecutor.clients(w, editor.head);
    ExodusExecutor.engine.clients()
      .then((rows) => w.SetClients(rows))
      .catch((err) => console.warn("[Exodus] Clientes:", err));
    ExodusExecutor.workspaceActions(w, f, editor, execute);
    const nav = w.Root.querySelector(".tabbar");
    nav.addEventListener("wheel", (e) => {
      if (e.deltaY && nav.scrollWidth > nav.clientWidth) {
        e.preventDefault();
        nav.scrollLeft += e.deltaY;
      }
    }, { passive: false });
    refresh();
  };
})();
