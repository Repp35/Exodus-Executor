(() => {
  ExodusExecutor.runtime = (w, f) => {
    const invoke = window.__TAURI__?.core?.invoke;
    let refreshing = false, executing = false;
    const refreshClients = async () => {
      if (!invoke || refreshing) return;
      refreshing = true;
      try {
        w.SetClients(await invoke("list_roblox_clients"));
      } catch (error) {
        w.SetClients([]);
        // Discovery errors are shown when the user opens the client picker.
        console.warn("[Exodus] Clientes:", error);
      } finally {
        refreshing = false;
      }
    };
    w.RefreshClients = refreshClients;
    if (invoke) {
      refreshClients();
      const timer = setInterval(refreshClients, 3000);
      w.signal.addEventListener("abort", () => clearInterval(timer), { once: true });
    }
    const execute = async (source = f.active()?.text) => {
      if (executing) return;
      if (!invoke) return w.Notify("Execução indisponível", "Abra o aplicativo no Windows.", "warn");
      if (!source?.trim()) return w.Notify("Script vazio", "Abra ou escreva um script primeiro.", "warn");
      const ids = w.SelectedClientIds();
      if (!ids.length) return w.Notify("Nenhum cliente selecionado", "Abra Clientes e marque um processo Roblox.", "warn");
      executing = true;
      let sent = 0;
      try {
        for (const pid of ids) {
          try {
            await invoke("execute_roblox_script", { pid, source });
            sent++;
            w.Output?.append(`Enviado ao Roblox (PID ${pid})`, "success");
          } catch (error) {
            w.Output?.append(`PID ${pid}: ${String(error)}`, "error");
          }
        }
        w.Notify(sent ? "Script enviado" : "Falha ao enviar script",
          `${sent} de ${ids.length} cliente(s). Consulte Output para detalhes.`, sent === ids.length ? "success" : "warn");
      } finally {
        executing = false;
      }
    };
    return execute;
  };
})();
