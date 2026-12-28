window.mountExodus = async () => {
  const invokeUpdate = window.__TAURI__?.core?.invoke;
  if (invokeUpdate) {
    const message = document.createElement("div");
    message.textContent = "Verificando atualizações do Exodus…";
    message.style.cssText = "position:fixed;inset:0;display:grid;place-items:center;color:#eee;font:14px sans-serif;background:#161226";
    document.body.append(message);
    try { await invokeUpdate("apply_available_update"); }
    catch (error) { console.warn("[Exodus] Atualização indisponível:", error); }
    finally { message.remove(); }
  }
  try {
    const invoke = window.__TAURI__?.core?.invoke;
    if (invoke) {
      const saved = await invoke("get_ui_options");
      if (saved && typeof saved === "object") {
        const key = "Exodus Executor";
        let current = {};
        try {
          current = JSON.parse(localStorage.getItem(key) || "{}") || {};
        } catch {}
        localStorage.setItem(key, JSON.stringify({ ...current, ...saved }));
      }
    }
  } catch {}
  const w = (window.Exodus = ExodusUI.CreateWindow({
    Native: !!window.__TAURI__?.window?.getCurrentWindow,
    Title: "Exodus Executor",
    Version: "v" + (window.__TAURI__?.app?.getVersion ? await window.__TAURI__.app.getVersion() : "0.1.3"),
    Author: "by deltapolinha_2915",
  }));
  ExodusExecutor.liveAssets(w);
  await ExodusExecutor.loadExecutorPreferences(w);
  const exec = w.AddTab("executor", { Title: "Executor", Icon: "home" }),
    scripts = w.AddTab("scripts", { Title: "Scripts", Icon: "commands" }),
    search = w.AddTab("search", { Title: "Pesquisar", Icon: "search" }),
    output = w.AddTab("output", { Title: "Output", Icon: "terminal" }),
    config = w.AddConfigTab("config", { Custom: true }),
    info = w.AddInfoTab("info", { Custom: true });
  ExodusExecutor.nativeFiles(w);
  await ExodusExecutor.workspace(w, exec, scripts, search);
  const close = w.Close;
  let checkingClose = false;
  if (!window.__TAURI__?.window?.getCurrentWindow) w.Close = async (after) => {
    if (checkingClose || w.closing) return;
    checkingClose = true;
    w.Content.inert = true;
    const ok = await w.Files.flush();
    checkingClose = false;
    if (ok) close(after);
    else {
      w.Content.inert = !!w.Modal;
      w.Dialog({
        Title: "Fechar sem gravar?",
        Text: "Algumas alterações não foram gravadas. Exporte os textos importantes antes de fechar.",
        Danger: true,
        Ok: "Fechar sem gravar",
        Callback: () => close(after),
      });
    }
  };
  w.Output = ExodusExecutor.output(w, output.Element);
  await ExodusExecutor.settings(w, config);
  ExodusExecutor.info(w, info);
  const page = location.hash.replace(/^#\/?/, "");
  if (page) w.SelectTab(page);
  if (
    w.SetViewportMode &&
    new URLSearchParams(location.search).get("viewport") === "1"
  )
    w.SetViewportMode(true);
  const native = await ExodusDesktop(w);
  w.Show(!native && w.Options.startMin.Value);
  return w;
};
mountExodus();
