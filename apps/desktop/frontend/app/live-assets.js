// Personalizações do usuário são lidas da pasta de dados, sem reiniciar a janela.
ExodusExecutor.liveAssets = (w) => {
  const core = window.__TAURI__?.core;
  if (!core?.invoke) return;
  const style = document.createElement("style");
  style.id = "exodus-user-style";
  document.head.append(style);
  let previous = "", stopped = false;
  async function refresh() {
    if (stopped) return;
    try {
      const { css, wallpaper, revision } = await core.invoke("get_user_assets");
      const key = JSON.stringify([css, wallpaper, revision]);
      if (key !== previous) {
        previous = key;
        style.textContent = css;
        const root = document.documentElement.style;
        if (wallpaper && core.convertFileSrc) {
          const url = core.convertFileSrc(wallpaper) + "?v=" + revision;
          root.setProperty("--desktop", `linear-gradient(128deg, #22104755, #14224a24 44%, #10042466), url("${url}") center/cover no-repeat`);
        } else root.removeProperty("--desktop");
      }
    } catch (error) {
      console.warn("[Exodus] Assets:", error);
    }
    if (!stopped) timer = setTimeout(refresh, 2000);
  }
  let timer;
  w.signal.addEventListener("abort", () => {
    stopped = true;
    clearTimeout(timer);
    style.remove();
    document.documentElement.style.removeProperty("--desktop");
  }, { once: true });
  refresh();
};
