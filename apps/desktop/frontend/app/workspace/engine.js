(() => {
  // The only native boundary used by editor, catalog and saved scripts.
  ExodusExecutor.engine = (w, files, invoke = window.__TAURI__?.core?.invoke) => {
    const maxSourceBytes = 1024 * 1024;
    let state = "unavailable", busy = false, timer, statusRequest, clientsRequest;
    const attaching = new Map(), retryAfter = new Map(), autoRetryAfter = new Map();
    const attempted = new Set();
    const autoExecuted = new Set(), autoExecuting = new Set();
    let connected = new Set();
    const alive = () => !w.signal.aborted && !w.closing;
    const unavailable = (error) => ({ state: "unavailable", error });
    w.EngineStatus = unavailable("Abra o aplicativo desktop para consultar o motor.");
    const publishClients = (rows) => {
      w.SetClients(rows);
      w.SetStatus?.(rows.some(row => row?.state === "attached"));
    };

    async function autoExecute(row) {
      const pid = row.pid;
      autoExecuting.add(pid);
      try {
        const names = await invoke("engine_auto_execute", { clientId: row.id });
        if (connected.has(pid)) autoExecuted.add(pid);
        autoRetryAfter.delete(pid);
        if (alive() && names?.length)
          w.Output?.append(`Auto Execute: ${names.length} script(s) enviados ao cliente ${pid}.`, "info");
      } catch (error) {
        autoRetryAfter.set(pid, Date.now() + 30000);
        if (alive()) {
          w.Output?.append(`Auto Execute ${pid}: ${String(error)}`, "error");
          w.Notify("Auto Execute falhou", String(error), "error");
        }
      } finally {
        autoExecuting.delete(pid);
      }
    }

    function refreshClients() {
      if (!invoke || !alive()) return Promise.resolve();
      if (clientsRequest) return clientsRequest;
      clientsRequest = (async () => {
        try {
          const rows = await invoke("engine_clients");
          if (!Array.isArray(rows)) throw new Error("Lista de clientes inválida");
          if (alive()) {
            publishClients(rows);
            const present = new Set(rows.filter(Boolean).map(row => row.pid));
            for (const pid of retryAfter.keys()) if (!present.has(pid)) retryAfter.delete(pid);
            for (const pid of autoRetryAfter.keys()) if (!present.has(pid)) autoRetryAfter.delete(pid);
            for (const pid of attempted) if (!present.has(pid)) attempted.delete(pid);
            connected = new Set(rows.filter(row => row?.state === "attached").map(row => row.pid));
            for (const pid of autoExecuted) if (!connected.has(pid)) autoExecuted.delete(pid);
            if (w.ExecutorPreferences?.autoExecute)
              for (const row of rows)
                if (row?.state === "attached" && !autoExecuted.has(row.pid) && !autoExecuting.has(row.pid) &&
                    Date.now() >= (autoRetryAfter.get(row.pid) || 0))
                  void autoExecute(row);
            if (state === "ready")
              for (const row of rows)
                if (row?.state === "detected" && !attaching.has(row.id) &&
                    (!attempted.has(row.pid) || w.ExecutorPreferences?.autoReconnect !== false) &&
                    Date.now() >= (retryAfter.get(row.pid) || 0))
                  void attach(row.id);
          }
        } catch (error) {
          if (alive()) {
            publishClients([]);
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
            publishClients([]);
          }
        }
      })().finally(() => { statusRequest = undefined; });
      return statusRequest;
    }

    w.signal.addEventListener("abort", () => clearInterval(timer), { once: true });
    w.RefreshClients = refreshClients;
    w.RefreshEngineStatus = initialize;
    function attach(clientId) {
      if (!invoke || !alive()) return Promise.resolve(false);
      if (attaching.has(clientId)) return attaching.get(clientId);
      attempted.add(Number(clientId));
      const request = (async () => {
        try {
          const receipt = await invoke("engine_attach", { clientId });
          if (!alive()) return false;
          if (receipt?.attached !== true) throw new Error("Attach não confirmado pelo motor.");
          retryAfter.delete(Number(clientId));
          w.Output?.append(`Cliente ${clientId} conectado.`, "info");
          // When auto attach started in a discovery request, wait for that
          // request to finish before querying the new attached state.
          if (clientsRequest) await clientsRequest;
          if (alive()) await refreshClients();
          return true;
        } catch (error) {
          retryAfter.set(Number(clientId), Date.now() + 30000);
          if (alive()) w.Output?.append(`Attach ${clientId}: ${String(error)}`, "error");
          return false;
        }
      })();
      const tracked = request.finally(() => attaching.delete(clientId));
      attaching.set(clientId, tracked);
      return tracked;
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
