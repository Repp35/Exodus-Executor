(() => {
  // Contrato único entre interface e backend, sem acoplamento a uma DLL.
  const invoke = () => window.__TAURI__?.core?.invoke;
  const disconnected = {
    backend: "none",
    connected: false,
    supportsExecution: false,
    message: "Motor indisponível na prévia web.",
  };

  ExodusExecutor.engine = {
    status: async () => invoke()
      ? invoke()("engine_status")
      : { ...disconnected },
    clients: async () => invoke() ? invoke()("engine_clients") : [],
    execute: async (source, clients = []) => {
      if (!invoke()) {
        return {
          accepted: false,
          backend: "none",
          message: "Abra o aplicativo desktop para usar um backend de execução.",
        };
      }
      return invoke()("engine_execute", {
        source: typeof source === "string" ? source : "",
        clients: Array.isArray(clients) ? clients.map(String) : [],
      });
    },
  };
})();
