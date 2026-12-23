(() => {
  ExodusExecutor.storageSettings = (w) => {
    const invoke = window.__TAURI__?.core?.invoke;
    const base = () => w.Options.baseFolder;
    let applied;
    async function showBaseDir() {
      if (invoke) {
        try {
          applied = await invoke("get_base_dir");
          base().SetValue(applied, true);
          return;
        } catch {}
      }
      base().SetValue("Pasta do executável (só no app)", true);
    }
    async function applyBaseDir(path) {
      if (!invoke) return;
      const dir = (path || "").trim();
      if (!dir) return showBaseDir();
      if (dir === applied) return;
      try {
        applied = await invoke("set_base_dir", { path: dir });
        base().SetValue(applied, true);
        w.Notify("Pasta do executor alterada", base().Value, "success");
      } catch (e) {
        w.Notify(typeof e === "string" ? e : "Pasta inválida", "", "warn");
        showBaseDir();
      }
    }
    function mount() {
      const field = base().Element.querySelector("input");
      // Apply only on a deliberate commit (Enter or blur), not while the
      // user is still typing a directory path.
      field.addEventListener("change", () => applyBaseDir(field.value), { signal: w.signal });
      field.addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); field.blur(); }
      }, { signal: w.signal });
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
