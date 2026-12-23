(() => {
  const GITHUB_URL = "https://github.com/Repp35/Exodus-executor";
  const openExternal = (url) => {
    const opener = window.__TAURI__?.opener?.openUrl;
    if (opener) opener(url).catch(() => window.open(url, "_blank", "noopener"));
    else window.open(url, "_blank", "noopener");
  };
  ExodusExecutor.info = (w, t) => {
    const about = t.AddSection("Sobre"),
      rb = t.AddSection("Roblox");
    t.Element.classList.add("infoPage");
    for (const [id, Title, Default] of [
      ["appName", "Nome", w.Name],
      ["version", "Versão", w.Version],
      ["author", "Autor", "deltapolinha_2915"],
    ])
      about.AddDisplay(id, { Title, Default });
    about.AddButton("github", {
      Title: "Repo do executor",
      Text: "Abrir no GitHub",
      Icon: "github",
      Callback: () => openExternal(GITHUB_URL),
    });
    const empty = rb.AddAlert("roblox-empty", { Title: "Nenhum Roblox ativo" });
    const fields = {
      client: "Cliente",
      clientVersion: "Versão do cliente",
      placeId: "PlaceId",
      game: "Jogo",
      player: "Jogador",
      userId: "UserId",
    };
    for (const [id, Title] of Object.entries(fields))
      rb.AddDisplay("rb." + id, { Title, Default: "—" });
    window.ExodusRoblox = {
      update(data) {
        empty.SetVisible(!data);
        for (const id of Object.keys(fields))
          w.Options["rb." + id].SetValue(data?.[id] ?? "—");
        w.SetStatus(!!data?.connected);
      },
    };
    w.signal.addEventListener("abort", () => delete window.ExodusRoblox);
  };
})();
