(() => {
  // The only native boundary used by editor, catalog and saved scripts.
  ExodusExecutor.engine = (w, files, invoke = window.__TAURI__?.core?.invoke) => {
    const maxSourceBytes = 1024 * 1024;
    let state = "unavailable", busy = false, timer, statusRequest, clientsRequest;
    const attaching = new Set(), retryAfter = new Map();
    const alive = () => !w.signal.aborted && !w.closing;
    const unavailable = (error) => ({ state: "unavailable", error });
    w.EngineStatus = unavailable("Abra o aplicativo desktop para consultar o motor.");

    function refreshClients() {
      if (!invoke || !alive()) return Promise.resolve();
      if (clientsRequest) return clientsRequest;
      clientsRequest = (async () => {
        try {
          const rows = await invoke("engine_clients");
          if (!Array.isArray(rows)) throw new Error("Lista de clientes inválida");
          if (alive()) {
            w.SetClients(rows);
            const present = new Set(rows.map(row => row.pid));
            for (const pid of retryAfter.keys()) if (!present.has(pid)) retryAfter.delete(pid);
            if (w.ExecutorPreferences?.autoAttach && state === "ready")
              for (const row of rows)
                if (row.state === "detected" && !attaching.has(row.id) &&
                    Date.now() >= (retryAfter.get(row.pid) || 0))
                  void attach(row.id);
          }
        } catch (error) {
          if (alive()) {
            w.SetClients([]);
            w.Output?.append(`Clientes: ${String(error)}`, "error");
          }
        }
      })().finally(() => { clientsRequest = undefined; });
      return clientsRequest;
    }

    function initialize() {
      if (!invoke || !alive()) return Promise.resolve();
      if (statusRequest) return statusRequest;
      clearInterval(timer);
      timer = undefined;
      statusRequest = (async () => {
        try {
          const status = await invoke("engine_status");
          if (!alive()) return;
          if (!status || !["ready", "unavailable"].includes(status.state))
            throw new Error("Resposta de estado inválida");
          state = status.state;
          w.EngineStatus = status;
          await refreshClients();
          if (state === "ready" && alive()) timer = setInterval(refreshClients, 3000);
        } catch (error) {
          if (alive()) {
            state = "unavailable";
            w.EngineStatus = unavailable(String(error));
            w.SetClients([]);
          }
        }
      })().finally(() => { statusRequest = undefined; });
      return statusRequest;
    }

    w.signal.addEventListener("abort", () => clearInterval(timer), { once: true });
    w.RefreshClients = refreshClients;
    w.RefreshEngineStatus = initialize;
    async function attach(clientId) {
      if (!invoke || !alive() || attaching.has(clientId)) return false;
      attaching.add(clientId);
      try {
        const receipt = await invoke("engine_attach", { clientId });
        if (!alive()) return false;
        if (receipt?.attached !== true) throw new Error("Attach não confirmado pelo motor.");
        w.Output?.append(`Cliente ${clientId} conectado.`, "info");
        await refreshClients();
        return true;
      } catch (error) {
        retryAfter.set(Number(clientId), Date.now() + 30000);
        if (alive()) w.Output?.append(`Attach ${clientId}: ${String(error)}`, "error");
        return false;
      } finally {
        attaching.delete(clientId);
      }
    }
    w.AttachClient = attach;
    const started = (w.EngineReady = initialize());

    async function execute(source = files.active()?.text) {
      if (busy || !alive()) return;
      // Acquire before the first await so simultaneous clicks cannot both send.
      busy = true;
      try {
        if (typeof source !== "string" || !source.trim())
          return w.Notify("Script vazio", "Abra ou escreva um script primeiro.", "warn");
        if (new TextEncoder().encode(source).byteLength > maxSourceBytes)
          return w.Notify("Script muito grande", "O limite de envio é 1 MiB em UTF-8.", "warn");
        await started;
        if (!alive()) return;
        if (state !== "ready") await initialize();
        if (!alive()) return;
        if (state !== "ready")
          return w.Notify("Execução indisponível", w.EngineStatus?.error || "O motor desta versão não iniciou.", "warn");
        const clientIds = [...new Set(w.SelectedClientIds())].filter(id => typeof id === "string" && id.trim());
        if (!clientIds.length) {
          void w.ShowClients?.();
          return w.Notify("Nenhum cliente selecionado", "Escolha um ou mais clientes na janela Clientes.", "warn");
        }
        const result = await invoke("engine_execute", { source, clientIds });
        if (!alive()) return;
        if (result?.accepted !== true) throw new Error("O motor não confirmou o recebimento do script.");
        w.Output?.append(`Solicitação aceita para ${clientIds.length} cliente(s).`, "info");
        w.Notify("Solicitação aceita", `${clientIds.length} cliente(s).`, "success");
      } catch (error) {
        if (alive()) {
          w.Output?.append(`Falha no envio: ${String(error)}`, "error");
          w.Notify("Falha no envio", String(error), "error");
        }
      } finally {
        busy = false;
      }
    }
    return { execute, refreshClients, started };
  };
})();
