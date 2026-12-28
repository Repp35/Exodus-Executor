(() => {
  ExodusExecutor.storageSettings = (w) => {
    const invoke = window.__TAURI__?.core?.invoke;
    const base = () => w.Options.baseFolder;
    let applied, changing = false;
    async function showBaseDir() {
      if (invoke) {
        try {
          applied = await invoke("get_base_dir");
          base().SetValue(applied, true);
          return;
        } catch {}
      }
      base().SetValue("Pasta de dados (só no app)", true);
    }
    async function applyBaseDir(path) {
      if (!invoke || changing) return;
      const dir = (path || "").trim();
      if (!dir) return showBaseDir();
      if (dir === applied) return;
      changing = true;
      w.Content.inert = true;
      try {
        const [saved] = await Promise.all([w.Files.flush(), w.FlushUIOptions(), w.SaveExecutorPreferences()]);
        if (saved === false) throw new Error("Exporte os textos que não puderam ser gravados antes de trocar a pasta.");
        w.Resetting = true;
        applied = await invoke("set_base_dir", { path: dir });
        base().SetValue(applied, true);
        w.Files.closeStorage();
        location.reload();
      } catch (e) {
        w.Resetting = false;
        w.Notify(typeof e === "string" ? e : "Pasta inválida", "", "warn");
        await showBaseDir();
      } finally {
        changing = false;
        if (!w.Resetting) w.Content.inert = !!w.Modal;
      }
    }
    function resetExodus() {
      let confirmation;
      w.Dialog({
        Title: "Apagar todos os dados do Exodus?",
        Text: "Scripts salvos, autoexec, workspace, imagens, configs e preferências serão apagados. Isso não pode ser desfeito. Digite APAGAR para confirmar.",
        Ok: "Apagar tudo",
        Danger: true,
        Build(dialog) {
          confirmation = document.createElement("input");
          confirmation.className = "field";
          confirmation.placeholder = "Digite APAGAR";
          confirmation.setAttribute("aria-label", "Digite APAGAR para confirmar");
          confirmation.required = true;
          confirmation.autocomplete = "off";
          confirmation.oninput = () => confirmation.setCustomValidity("");
          dialog.append(confirmation);
        },
        Validate: () => {
          confirmation.setCustomValidity(
            confirmation.value.trim() === "APAGAR" ? "" : "Digite APAGAR para confirmar.",
          );
          return confirmation.reportValidity();
        },
        Callback: async () => {
          w.Content.inert = true;
          try {
            await Promise.all([w.Files.flush(), w.FlushUIOptions(), w.SaveExecutorPreferences()]);
            w.Resetting = true;
            if (invoke) await invoke("reset_exodus");
            w.Files.closeStorage();
            await new Promise((resolve, reject) => {
              const request = indexedDB.deleteDatabase("exodus.workspace");
              request.onsuccess = resolve;
              request.onerror = () => reject(request.error);
              request.onblocked = () => reject(new Error("Feche as outras janelas do Exodus e tente novamente."));
            });
            const prefix = JSON.stringify([w.Name, "ExodusUi"]).slice(0, -1);
            for (const key of Object.keys(localStorage))
              if (key === w.Name || key === w.Name + ".glassRevision" ||
                  key === "exodus.executor.preferences" || key === "exodus.workspace.v1" ||
                  key.startsWith(prefix)) localStorage.removeItem(key);
            location.reload();
          } catch (error) {
            w.Resetting = false;
            w.Content.inert = false;
            w.Notify("Falha ao restaurar o Exodus", String(error), "error");
          }
        },
      });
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
        resetExodus,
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
