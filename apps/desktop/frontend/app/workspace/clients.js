(({ el }) => {
  ExodusExecutor.clients = (w, head) => {
    let clients = [];
    let automaticSelection = null;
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
      let selected = clients
        .filter((c) => c.state === "attached" && selection.Value.includes(c.id))
        .map((c) => c.id);
      const attached = clients.filter((c) => c.state === "attached");
      if (automaticSelection && attached.length > 1 &&
          selected.length === 1 && selected[0] === automaticSelection) {
        selected = [];
        automaticSelection = null;
      }
      if (!selected.length && attached.length === 1) {
        selected = [attached[0].id];
        automaticSelection = attached[0].id;
      }
      selection.SetValue(selected);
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
          : clients.length ? "Selecione os clientes ou conecte um processo" : "Nenhum Roblox ativo",
        Cancel: null,
        Ok: "Fechar",
        Build: (d) => {
          for (const client of clients) {
            const row = el("label", "clientRow", d);
            const input = el("input", "", row);
            input.type = "checkbox";
            input.checked = selection.Value.includes(client.id);
            input.disabled = client.state !== "attached";
            input.onchange = () => {
              automaticSelection = null;
              selection.SetValue(
                input.checked
                  ? [...selection.Value, client.id]
                  : selection.Value.filter((id) => id !== client.id),
              );
            };
            const status = el("span", "", row, client.name +
              (client.version ? " · " + client.version : "") +
              (client.state === "attached" ? " · conectado" : " · detectado"));
            if (client.state !== "attached" && w.EngineStatus?.state === "ready") {
              const attach = el("button", "", row, "Conectar");
              attach.type = "button";
              attach.onclick = async (event) => {
                event.preventDefault();
                event.stopPropagation();
                attach.disabled = true;
                const ok = await w.AttachClient(client.id);
                if (ok) {
                  status.textContent = client.name + " · conectado";
                  attach.remove();
                } else {
                  attach.disabled = false;
                  w.Notify("Falha no attach", "Veja o Output para detalhes.", "error");
                }
              };
            }
          }
        },
      });
    };
  };
})(ExodusCore);
