(() => {
  // The UI only speaks to this boundary. Native engines can change without
  // changing the editor, saved scripts, catalog, or keyboard shortcuts.
  ExodusExecutor.engine = (w, files, invoke = window.__TAURI__?.core?.invoke) => {
    let state = "unavailable";
    let busy = false;
    let refreshing = false;
    let timer;

    async function refreshClients() {
      if (!invoke || refreshing) return;
      refreshing = true;
      try {
        w.SetClients(await invoke("engine_clients"));
      } catch (error) {
        w.SetClients([]);
        w.Output?.append(`Clientes: ${String(error)}`, "error");
      } finally {
        refreshing = false;
      }
    }

    async function initialize() {
      if (!invoke) return;
      clearInterval(timer);
      timer = undefined;
      try {
        const status = await invoke("engine_status");
        state = status?.state === "ready" ? "ready" : "unavailable";
        w.EngineStatus = status;
        if (!w.signal.aborted) await refreshClients();
        if (state === "ready" && !w.signal.aborted) {
          timer = setInterval(refreshClients, 3000);
        }
      } catch (error) {
        state = "unavailable";
        w.EngineStatus = { state, error: String(error) };
      }
    }

    w.signal.addEventListener("abort", () => clearInterval(timer), { once: true });
    w.RefreshClients = refreshClients;
    w.RefreshEngineStatus = initialize;
    const started = initialize();
    w.EngineReady = started;

    async function execute(source = files.active()?.text) {
      if (busy || w.signal.aborted || w.closing) return;
      await started;
      if (state !== "ready") await initialize();
      if (state !== "ready")
        return w.Notify("Execução indisponível", w.EngineStatus?.error || "O motor desta versão não iniciou.", "warn");
      if (typeof source !== "string" || !source.trim())
        return w.Notify("Script vazio", "Abra ou escreva um script primeiro.", "warn");
      const clientIds = w.SelectedClientIds();
      if (!clientIds.length)
        return w.Notify("Nenhum cliente selecionado", "Abra Clientes e selecione um processo.", "warn");
      busy = true;
      try {
        await invoke("engine_execute", { source, clientIds });
        w.Output?.append(`Solicitação enviada para ${clientIds.length} cliente(s).`, "info");
        w.Notify("Solicitação enviada", `${clientIds.length} cliente(s).`, "success");
      } catch (error) {
        w.Output?.append(`Falha no envio: ${String(error)}`, "error");
        w.Notify("Falha no envio", String(error), "error");
      } finally {
        busy = false;
      }
    }
    return { execute, refreshClients, started };
  };
})();
