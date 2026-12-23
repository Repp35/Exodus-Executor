ExodusExecutor.nativeFiles = (w) => {
  if (!window.__TAURI__?.core?.invoke) return;
    w.SaveFile = async (name, text) => {
      try {
        const saved = await window.__TAURI__.core.invoke("save_script", {
          name,
          text,
        });
        if (saved) w.Notify("Arquivo salvo", name, "success");
      } catch (err) {
        w.Notify("Arquivo", String(err), "warn");
      }
    };
};
