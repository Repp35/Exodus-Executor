window.ExodusDesktop = async (w) => {
  const native = window.__TAURI__?.window?.getCurrentWindow?.();
  if (native) {
    document.documentElement.classList.add("native");

    const report = (err) => w.Notify("Janela", String(err), "warn");
    w.Minimize = () => native.minimize().catch(report);
    const invoke = window.__TAURI__.core.invoke;
    await ExodusWindowIcon(w, native);
    if (w.Options.restoreWindow.Value)
      await invoke("restore_window_geometry").catch(report);
    const key = w.Options.keyMin;
    let registered = null,
      updating = false,
      desired = key.Value;
    async function register() {
      if (updating) return;
      updating = true;
      try {
        while (desired !== registered) {
          const requested = desired;
          try {
            await invoke("set_panel_hotkey", { key: requested });
            registered = requested;
            w.NativeHotkey = true;
          } catch (err) {
            report("Atalho global indisponível: " + err);
            if (desired !== requested) continue;
            if (registered) {
              desired = registered;
              key.SetValue(registered);
            } else w.NativeHotkey = false;
            break;
          }
        }
      } finally {
        updating = false;
      }
    }
    key.OnChanged((v) => {
      desired = v;
      register();
    });
    await register();
    w.OnShortcutCapture = (active) =>
      invoke("set_shortcut_capture", { active }).catch(report);
    let stopListening;
    try {
      stopListening = await window.__TAURI__.event?.listen(
        "panel-key-captured",
        (e) => w.Capture?.(e.payload),
      );
    } catch (err) {
      report(err);
    }
    if (stopListening)
      w.signal.addEventListener("abort", stopListening, { once: true });
    window.addEventListener("blur", () => w.Capture?.(null), {
      signal: w.signal,
    });
    const max = w.Root.querySelector("#btn-max");
    let revision = 0;
    async function sync() {
      const token = ++revision;
      try {
        const value = await native.isMaximized();
        if (token !== revision || w.signal.aborted) return;
        if (w.Root.classList.contains("maximized") !== value) {
          w.Motion.to(
            max,
            { scale: 1, startAt: { scale: 0.82 }, ease: "back.out(1.8)" },
            0.26,
          );
          w.Root.classList.toggle("maximized", value);
        }
        max.setAttribute("aria-pressed", String(value));
        ExodusCore.label(max, value ? "Restaurar tamanho" : "Maximizar");
      } catch (e) {
        report(e);
      }
    }
    w.Maximize = () => native.toggleMaximize().then(sync).catch(report);
    w.Restore = () => native.unminimize().catch(report);
    max.onclick = w.Maximize;
    let resizeTimer;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(sync, 90);
    }, { signal: w.signal });
    w.signal.addEventListener("abort", () => clearTimeout(resizeTimer));
    window.addEventListener("focus", sync, { signal: w.signal });
    sync();
    const bar = w.Root.querySelector(".titlebar");
    bar.addEventListener("mousedown", (e) => {
      if (e.button || e.target.closest("button") || w.Modal) return;
      if (e.detail === 2) w.Maximize();
      else if (e.detail === 1) native.startDragging().catch(report);
    });
    // Native acrylic is applied only after the frontend becomes visible.
    // Tauri does not expose a portable animated acrylic intensity.
    let effectQueue = Promise.resolve(),
      effectRevision = 0;
    if (/Windows/i.test(navigator.userAgent)) {
      let visibleGlass = false;
      const setGlass = (visible) => {
        visibleGlass = visible;
        visible = visible && w.Options.blurStrength.Value > 0;
        const revision = ++effectRevision;
        const enqueue = () => {
          if (revision !== effectRevision) return;
          effectQueue = effectQueue
            .then(() => {
              if (revision !== effectRevision) return;
              return visible
                ? native.setEffects({ effects: ["acrylic"] })
                : native.clearEffects();
            })
            .catch(report);
        };
        if (visible)
          requestAnimationFrame(() => requestAnimationFrame(enqueue));
        else enqueue();
      };
      setGlass(false);
      w.Options.blurStrength.OnChanged(() => setGlass(visibleGlass));
      w.Root.addEventListener("exodus:glass", (e) => setGlass(e.detail), {
        signal: w.signal,
      });
    }
    const close = w.Close;
    let closing = false;
    w.Close = async (after, discard = false) => {
      if (closing || w.closing) return;
      closing = true;
      w.Content.inert = true;
      if (w.Files && !discard && !await w.Files.flush()) {
        closing = false;
        w.Content.inert = !!w.Modal;
        w.Dialog({
          Title: "Fechar sem gravar?",
          Text: "Algumas alterações não foram gravadas. Exporte os textos importantes antes de fechar.",
          Danger: true,
          Ok: "Fechar sem gravar",
          Callback: () => w.Close(after, true),
        });
        return;
      }
      const save = w.Options.restoreWindow.Value
        ? invoke("save_window_geometry").catch(report)
        : Promise.resolve();
      close(() =>
        Promise.all([
          save,
          effectQueue,
          w.SaveExecutorPreferences(),
          w.FlushUIOptions(),
        ])
          .then(() => (after ? after() : native.destroy()))
          .catch(report),
      );
    };
    // Native close requests (Alt+F4, taskbar close) use the same animated
    // lifecycle instead of letting the operating system destroy the WebView.
    if (typeof native.onCloseRequested === "function")
      native
        .onCloseRequested((event) => {
          event.preventDefault();
          w.Close();
        })
        .then((unlisten) => {
          if (typeof unlisten !== "function") return;
          if (w.signal.aborted) unlisten();
          else
            w.signal.addEventListener("abort", () => unlisten(), {
              once: true,
            });
        })
        .catch(report);
    const edges = {
      n: "North",
      ne: "NorthEast",
      e: "East",
      se: "SouthEast",
      s: "South",
      sw: "SouthWest",
      w: "West",
      nw: "NorthWest",
    };
    for (const edge of w.Root.querySelectorAll(".edge"))
      edge.onmousedown = (e) => {
        if (!e.button && !w.Modal)
          native.startResizeDragging(edges[edge.dataset.edge]).catch(report);
      };
    if (w.Options.startMin.Value) w.Minimize();
  }
  return !!native;
};
