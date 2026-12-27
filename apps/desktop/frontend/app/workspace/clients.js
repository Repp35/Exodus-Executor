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
      const existing = new Set(clients.map((c) => c.id));
      clients = Array.isArray(rows)
        ? rows.filter((c) => c && c.id != null && c.name)
        : [];
      selection.SetValue(
        clients
          .filter((c) => !existing.has(c.id) || selection.Value.includes(c.id))
          .map((c) => c.id),
      );
    };
    w.SelectedClientIds = () => [...selection.Value];
    w.ShowClients = async () => {
      await w.RefreshClients?.();
      return w.Dialog({
        Title: "Clientes",
        Text: clients.length ? "Selecione os clientes" : "Nenhum Roblox ativo",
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
            el("span", "", row, client.name);
          }
        },
      });
    };
  };
})(ExodusCore);
