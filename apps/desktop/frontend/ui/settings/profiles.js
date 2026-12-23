(({ storage }) => {
  ExodusCore.profileActions = (w, manifest) => {
    const invoke = window.__TAURI__?.core?.invoke;
    const name = () => w.Options.cfgName, last = () => w.Options.lastSave;
    const stamp = () => new Date().toLocaleString("pt-BR");
    function applyValues(values) {
      let count = 0;
      for (const [id, v] of Object.entries(values || {}))
        if (w.Options[id]?.Config && w.Options[id].SetValue(v)) count++;
      return count;
    }
    async function profile(save) {
      const a = name().Value.trim();
      if (!a) return w.Notify("Dê um nome para a config", "", "warn");
      if (invoke) {
        try {
          if (save) {
            await invoke("save_named_config", {
              name: a,
              values: w.Snapshot(),
            });
            last().SetValue(stamp());
            return w.Notify("Config salva", a, "success");
          }
          const saved = await invoke("load_named_config", { name: a });
          if (!saved?.values)
            return w.Notify("Config não encontrada", a, "warn");
          applyValues(saved.values);
          name().SetValue(a, true);
          last().SetValue(
            saved.time ? new Date(saved.time).toLocaleString("pt-BR") : stamp(),
          );
          w.Notify("Config carregada", a, "success");
        } catch (e) {
          w.Notify(typeof e === "string" ? e : "Falha na config", a, "warn");
        }
        return;
      }
      const ok = save
        ? w.SaveConfig(a, "ExodusUi")
        : w.LoadConfig(a, "ExodusUi");
      if (ok && save) last().SetValue(stamp());
      if (ok && !save) {
        name().SetValue(a, true);
        const saved = storage.get(
          JSON.stringify([w.Name, "ExodusUi", a]),
          null,
        );
        if (saved?.time)
          last().SetValue(new Date(saved.time).toLocaleString("pt-BR"));
      }
      w.Notify(
        ok
          ? save
            ? "Config salva"
            : "Config carregada"
          : save
            ? "Falha ao salvar"
            : "Config não encontrada",
        a,
        ok ? "success" : "warn",
      );
    }
    function removeConfig() {
      const a = name().Value.trim();
      if (!a) return w.Notify("Dê um nome para a config", "", "warn");
      w.Dialog({
        Title: "Apagar a config?",
        Text: `A config "${a}" será apagada.`,
        Ok: "Apagar",
        Danger: true,
        Callback: async () => {
          if (invoke) {
            try {
              await invoke("delete_named_config", { name: a });
              last().SetValue("—");
              w.Notify("Config apagada", a, "success");
            } catch (e) {
              w.Notify(
                typeof e === "string" ? e : "Falha ao apagar",
                a,
                "warn",
              );
            }
            return;
          }
          try {
            localStorage.removeItem(JSON.stringify([w.Name, "ExodusUi", a]));
          } catch {}
          last().SetValue("—");
          w.Notify("Config apagada", a, "success");
        },
      });
    }
    const actions = {
      saveConfig: () => profile(true),
      loadConfig: () => profile(false),
      deleteConfig: () => removeConfig(),
      resetDefaults: () => {
        w.Dialog({
          Title: "Voltar para os padrões?",
          Text: "Todas as opções da interface voltam ao valor padrão.",
          Ok: "Restaurar",
          Callback: () => {
            // Restaura apenas os padrões da interface.
            const skip = new Set([
              "button",
              "readout",
              "progressbar",
              "display",
              "alert",
              "label",
              "paragraph",
            ]);
            const defaults = { startMin: false, debug: false };
            (function collect(components) {
              for (const c of components || []) {
                if (Array.isArray(c.components)) {
                  collect(c.components);
                  continue;
                }
                if (c.id === "baseFolder" || skip.has(c.type)) continue;
                if (c.default !== undefined) defaults[c.id] = c.default;
              }
            })((manifest.sections || []).flatMap((s) => s.components));
            // Somente opções do manifesto da interface são restauradas.
            for (const [id, v] of Object.entries(defaults))
              w.Options[id]?.SetValue(v);
            last().SetValue("—");
            w.persist(true);
            w.Notify("Padrões restaurados", "", "success");
          },
        });
      },
      clearConfigs: () => {
        w.Dialog({
          Title: "Limpar as configs?",
          Text: "Apaga as configs salvas e o auto save. As opções abertas continuam como estão.",
          Ok: "Limpar",
          Danger: true,
          Callback: async () => {
            await w.FlushUIOptions();
            if (invoke) {
              try {
                const n = await invoke("clear_configs");
                // The local mirror must not restore the removed native options.
                try { localStorage.removeItem(w.Name); } catch {}
                last().SetValue("—");
                w.Notify(
                  "Configs limpas",
                  n ? `${n} arquivo(s)` : "",
                  "success",
                );
              } catch (e) {
                w.Notify(
                  typeof e === "string" ? e : "Falha ao limpar",
                  "",
                  "warn",
                );
              }
              return;
            }
            let n = 0;
            const prefix = JSON.stringify([w.Name, "ExodusUi"]).slice(0, -1);
            for (const k of Object.keys(localStorage)) {
              if (k.startsWith(prefix) || k === w.Name) {
                try {
                  localStorage.removeItem(k);
                  n++;
                } catch {}
              }
            }
            last().SetValue("—");
            w.Notify("Configs limpas", n ? `${n} item(ns)` : "", "success");
          },
        });
      },
      setNavLimit: (v) => w.SetNavLimit(v),
      restart: () =>
        w.Dialog({
          Title: "Reiniciar a interface?",
          Text: "A janela será fechada e reaberta.",
          Ok: "Reiniciar",
          Callback: w.Restart,
        }),
    };

    return actions;
  };
})(ExodusCore);
