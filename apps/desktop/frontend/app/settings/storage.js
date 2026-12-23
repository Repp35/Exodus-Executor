(() => {
  ExodusExecutor.storageSettings = (w) => {
    const invoke = window.__TAURI__?.core?.invoke;
    const base = () => w.Options.baseFolder;
    async function showBaseDir() {
      if (invoke) {
        try {
          base().SetValue(await invoke("get_base_dir"), true);
          return;
        } catch {}
      }
      base().SetValue("Pasta do executável (só no app)", true);
    }
    async function applyBaseDir(path) {
      if (!invoke) return;
      const dir = (path || "").trim();
      if (!dir) return showBaseDir();
      try {
        base().SetValue(await invoke("set_base_dir", { path: dir }), true);
        w.Notify("Pasta do executor alterada", base().Value, "success");
      } catch (e) {
        w.Notify(typeof e === "string" ? e : "Pasta inválida", "", "warn");
        showBaseDir();
      }
    }
    let baseTimer = null;
    function mount() {
      base().OnChanged((v) => {
        clearTimeout(baseTimer);
        baseTimer = setTimeout(() => applyBaseDir(v), 500);
      });
      showBaseDir();
    }
    return {
      mount,
      actions: {
        chooseBaseDir: async () => {
          if (!invoke)
            return w.Notify("Escolher pasta só funciona no app", "", "warn");
          try {
            const dir = await invoke("pick_base_dir");
            if (dir) await applyBaseDir(dir);
          } catch (e) {
            w.Notify(
              typeof e === "string" ? e : "Falha ao trocar a pasta",
              "",
              "warn",
            );
          }
        },
      },
    };
  };
})();
