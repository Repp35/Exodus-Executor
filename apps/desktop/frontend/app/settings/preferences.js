ExodusExecutor.loadExecutorPreferences = async (w) => {
  const invoke = window.__TAURI__?.core?.invoke;
  w.ExecutorManifest = window.ExodusExecutorManifest;
  let preferences = ExodusCore.storage.get("exodus.executor.preferences", {});
  if (invoke) {
    try {
      w.ExecutorManifest = await invoke("get_executor_manifest");
      preferences = await invoke("get_executor_options");
    } catch (err) {
      w.Notify("Config do executor", String(err), "warn");
    }
  }
  w.ExecutorPreferences = {};
  for (const component of ExodusCore.manifestLeaves(w.ExecutorManifest))
    if (component.persist !== false) {
      const v = preferences?.[component.id],
        kind = component.type;
      const valid =
        kind === "toggle"
          ? typeof v === "boolean"
          : kind === "slider"
            ? Number.isInteger(v) && v >= component.min && v <= component.max
            : kind === "keybind"
              ? /^F(?:[1-9]|1[0-2])$/.test(v) && v !== "F2"
              : false;
      w.ExecutorPreferences[component.id] = valid ? v : component.default;
    }
  if (w.ExecutorPreferences.keyMin === w.ExecutorPreferences.keyExec)
    Object.assign(w.ExecutorPreferences, { keyMin: "F9", keyExec: "F5" });
  let saveQueue = Promise.resolve();
  let last = JSON.stringify(w.ExecutorPreferences), revision = 0;
  w.SaveExecutorPreferences = () => {
    const values = { ...w.ExecutorPreferences };
    const serialized = JSON.stringify(values);
    if (last === serialized) return saveQueue;
    last = serialized;
    const token = ++revision;
    const localOk = ExodusCore.storage.set("exodus.executor.preferences", values);
    if (invoke)
      saveQueue = saveQueue
        .then(() => token === revision ? invoke("set_executor_options", { values }) : undefined)
        .catch((err) => {
          if (token === revision) last = null;
          w.Notify("Config do executor", String(err), "warn");
        });
    else if (!localOk) {
      last = null;
      w.Notify("Config do executor", "Não foi possível gravar as opções.", "warn");
    }
    return saveQueue;
  };
};
