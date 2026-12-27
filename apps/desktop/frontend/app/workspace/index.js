(() => {
  ExodusExecutor.workspace = async (w, exec, saved, search) => {
    const invoke = window.__TAURI__?.core?.invoke;
    let busy = false;
    const execute = async () => {
      if (busy) return;
      if (!invoke) return w.Notify("Execução indisponível", "Abra o aplicativo Windows para executar.", "warn");
      const script = f.active()?.text || "";
      if (!script.trim()) return w.Notify("Script vazio", "Digite um script antes de executar.", "warn");
      const ids = w.SelectedClientIds();
      if (!ids.length) return w.Notify("Nenhum cliente selecionado", "Abra Clientes e selecione um processo.", "warn");
      busy = true;
      try {
        const result = await invoke("execute_script", { script, ids });
        w.Output?.append(`Enviado para ${result.sent} cliente(s).`, "success");
        w.Notify("Script enviado", `${result.sent} cliente(s).`, "success");
      } catch (err) {
        w.Output?.append(String(err), "error");
        w.Notify("Falha na execução", String(err), "error");
      } finally { busy = false; }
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
    if (invoke) {
      let loading = false, reported = false;
      const refreshClients = async () => {
        if (loading || w.closing) return;
        loading = true;
        try {
          w.SetClients(await invoke("engine_clients"));
          reported = false;
        } catch (err) {
          w.SetClients([]);
          if (!reported) {
            w.Output?.append(String(err), "warn");
            reported = true;
          }
        } finally { loading = false; }
      };
      setTimeout(refreshClients, 0);
      const timer = setInterval(refreshClients, 2000);
      w.signal.addEventListener("abort", () => clearInterval(timer), { once: true });
    }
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
