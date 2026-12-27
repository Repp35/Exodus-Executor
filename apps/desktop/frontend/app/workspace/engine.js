(() => {
  // The UI only speaks to this boundary. Native engines can change without
  // changing the editor, saved scripts, catalog, or keyboard shortcuts.
  ExodusExecutor.engine = (w, files, invoke = window.__TAURI__?.core?.invoke) => {
    let state = "unavailable";
    let busy = false;
    let refresh;
    let initialization;
    let timer;
    const closed = () => w.signal.aborted || w.closing;

    function refreshClients() {
      if (!invoke || closed()) return Promise.resolve();
      if (refresh) return refresh;
      refresh = (async () => {
        try {
          const clients = await invoke("engine_clients");
          if (!closed()) w.SetClients(clients);
        } catch (error) {
          if (!closed()) {
            w.SetClients([]);
            w.Output?.append(`Clientes: ${String(error)}`, "error");
          }
        }
      })().finally(() => { refresh = undefined; });
      return refresh;
    }

    function initialize() {
      if (!invoke || closed()) return Promise.resolve();
      if (initialization) return initialization;
      clearInterval(timer);
      timer = undefined;
      initialization = (async () => {
        try {
          const status = await invoke("engine_status");
          if (closed()) return;
          state = status?.state === "ready" ? "ready" : "unavailable";
          w.EngineStatus = status;
          await refreshClients();
          if (state === "ready" && !closed()) {
            timer = setInterval(refreshClients, 3000);
          }
        } catch (error) {
          if (closed()) return;
          state = "unavailable";
          w.EngineStatus = { state, error: String(error) };
          w.SetClients([]);
        }
      })().finally(() => { initialization = undefined; });
      return initialization;
    }

    w.signal.addEventListener("abort", () => clearInterval(timer), { once: true });
    w.RefreshClients = refreshClients;
    w.RefreshEngineStatus = initialize;
    const started = initialize();
    w.EngineReady = started;

    async function execute(source = files.active()?.text) {
      if (busy || closed()) return;
      // Claim the request before any await: clicks during startup must not queue
      // duplicate executions. Always release it, including validation failures.
      busy = true;
      try {
        if (typeof source !== "string" || !source.trim())
          return w.Notify("Script vazio", "Abra ou escreva um script primeiro.", "warn");
        await initialize();
        if (closed()) return;
        if (state !== "ready")
          return w.Notify("Execução indisponível", w.EngineStatus?.error || "O motor desta versão não iniciou.", "warn");
        const clientIds = [...new Set(w.SelectedClientIds())];
        if (!clientIds.length)
          return w.Notify("Nenhum cliente selecionado", "Abra Clientes e selecione um processo.", "warn");
        await invoke("engine_execute", { source, clientIds });
        if (closed()) return;
        w.Output?.append(`Solicitação enviada para ${clientIds.length} cliente(s).`, "info");
        w.Notify("Solicitação enviada", `${clientIds.length} cliente(s).`, "success");
      } catch (error) {
        if (closed()) return;
        w.Output?.append(`Falha no envio: ${String(error)}`, "error");
        w.Notify("Falha no envio", String(error), "error");
      } finally {
        busy = false;
      }
    }
    return { execute, refreshClients, started };
  };
})();
