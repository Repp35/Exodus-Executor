(({ el }) => {
  ExodusExecutor.clients = (w, head) => {
    let clients = [];
    const selection = w.Bind(
      "selectedClients",
      { Default: [], Persist: false },
      el("span", "clientState", head),
      () => {},
    );
    w.SetClients = (rows) => {
      const seen = new Set();
      clients = (Array.isArray(rows) ? rows : []).filter((c) => {
        if (!c || typeof c.id !== "string" || !c.id.trim() ||
            typeof c.name !== "string" || !c.name.trim() || seen.has(c.id)) return false;
        seen.add(c.id);
        return true;
      });
      selection.SetValue(
        clients
          .filter((c) => selection.Value.includes(c.id))
          .map((c) => c.id),
      );
    };
    w.SelectedClientIds = () => [...selection.Value];
    w.ShowClients = async () => {
      await w.EngineReady;
      await w.RefreshEngineStatus?.();
      if (w.signal.aborted || w.closing) return;
      return w.Dialog({
        Title: "Clientes",
        Text: w.EngineStatus?.state !== "ready"
          ? (w.EngineStatus?.error || "Motor indisponível nesta versão") +
            (clients.length ? " · Clientes detectados, ainda sem attach" : "")
          : clients.length ? "Selecione os clientes" : "Nenhum Roblox ativo",
        Cancel: null,
        Ok: "Fechar",
        Build: (d) => {
          for (const client of clients) {
            const row = el("label", "clientRow", d);
            const input = el("input", "", row);
            input.type = "checkbox";
            input.checked = selection.Value.includes(client.id);
            input.onchange = () =>
              selection.SetValue(
                input.checked
                  ? [...selection.Value, client.id]
                  : selection.Value.filter((id) => id !== client.id),
              );
            el("span", "", row, client.name +
              (client.version ? " · " + client.version : "") +
              (client.state === "detected" ? " · detectado" : ""));
          }
        },
      });
    };
  };
})(ExodusCore);
