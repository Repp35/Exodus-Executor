(({ el, icon, button, call, warn, storage, spec }) => {
  function states(w, key) {
    const current = Object.assign(Object.create(null), storage.get(key, {}));
    // Com o auto load desligado, a janela abre com os padrões — só o
    // auto save e o auto load voltam salvos, para o estado deles ficar.
    const skipRestore =
      Object.hasOwn(current, "autoLoad") && current.autoLoad === false;
    const all = (w.Options = Object.create(null));
    let loading = false;
    let saveQueue = Promise.resolve();
    // Grava o estado atual. Com o auto save desligado, nada é gravado —
    // exceto uma gravação forçada (w.persist(true)), que acontece quando
    // o próprio auto save/auto load muda, para o estado deles ficar salvo.
    let saveTimer, dirty = false, notified = false;
    function write() {
      if (w.Resetting) return Promise.resolve();
      clearTimeout(saveTimer);
      saveTimer = undefined;
      if (!dirty) return saveQueue;
      dirty = false;
      if (!storage.set(key, current)) {
        if (!notified) w.Notify("Armazenamento indisponível", "As alterações ficam nesta janela.", "warn");
        notified = true;
      } else notified = false;
      const invoke = window.__TAURI__?.core?.invoke;
      if (invoke && w.UIOptionIds) {
        const values = Object.fromEntries([...w.UIOptionIds]
          .filter(id => Object.hasOwn(current, id)).map(id => [id, current[id]]));
        saveQueue = saveQueue.then(() => invoke("save_ui_options", { values }))
          .catch(err => w.Notify("Config da interface", String(err), "warn"));
      }
      return saveQueue;
    }
    w.persist = (force = false) => {
      if (loading) return;
      if (!force && w.Options.autoSave?.Value === false) return;
      dirty = true;
      clearTimeout(saveTimer);
      if (force) return write();
      saveTimer = setTimeout(write, 200);
    };
    w.FlushUIOptions = write;
    window.addEventListener("pagehide", write, { signal: w.signal });
    w.signal.addEventListener("abort", write, { once: true });
    w.Snapshot = () =>
      Object.fromEntries(
        Object.entries(all)
          .filter(([, h]) => h.Config)
          .map(([id, h]) => [id, h.Value]),
      );
    w.SaveConfig = (name = "default", folder = "ExodusUi") =>
      storage.set(JSON.stringify([key, folder, name]), {
        time: Date.now(),
        values: w.Snapshot(),
      });
    w.LoadConfig = (name = "default", folder = "ExodusUi") => {
      const saved = storage.get(JSON.stringify([key, folder, name]), null);
      if (!saved?.values) return 0;
      loading = true;
      let count = 0;
      try {
        for (const [id, v] of Object.entries(saved.values))
          if (all[id]?.Config && all[id].SetValue(v)) count++;
      } finally {
        loading = false;
        w.persist();
      }
      return count;
    };
    w.Bind = (id, cfg, node, draw = () => {}, normalize = (v) => v) => {
      if (!id || Object.hasOwn(all, id))
        return warn("Id repetido ou vazio", id);
      const listeners = new Set();
      let value,
        alive = true;
      const persistent = cfg.Persist !== false;
      const h = {
        Id: id,
        Element: node,
        Config: cfg.Config ?? persistent,
        get Value() {
          return value;
        },
        GetValue: () => value,
        SetValue(v, init = false) {
          if (!alive) return false;
          const next = call(normalize, v);
          if (next === undefined || next === null) return false;
          if (!init && Object.is(next, value)) return true;
          const old = value;
          value = Array.isArray(next) ? Object.freeze([...next]) : next;
          if (persistent) {
            current[id] = value;
            if (!init) w.persist();
          }
          call(draw, value, init);
          if (!init) {
            call(cfg.Callback, value, old);
            for (const cb of listeners) call(cb, value, old);
          }
          return true;
        },
        OnChanged(cb) {
          listeners.add(cb);
          return () => listeners.delete(cb);
        },
        SetTitle(t) {
          if (h.Title) h.Title.textContent = t;
          else node.title = t;
          const field = node.querySelector("button,input");
          if (field) field.setAttribute("aria-label", t);
        },
        SetVisible(v) {
          node.hidden = !v;
        },
        SetEnabled(v) {
          node.inert = !v;
          node.classList.toggle("disabled", !v);
        },
        SetLocked(v) {
          node.classList.toggle("locked", v);
          for (const child of node.children)
            if (!child.matches(".always,.lockBadge")) child.inert = v;
          if (!v) node.querySelector(":scope>.lockBadge")?.remove();
          if (v && !node.querySelector(":scope>.lockBadge"))
            icon(el("div", "lockBadge", node), "lock");
        },
        Destroy() {
          if (!alive) return;
          alive = false;
          listeners.clear();
          delete all[id];
          w.Release(node);
          node.remove();
        },
      };
      node.dataset.id = id;
      all[id] = h;
      if (!(
        persistent &&
        Object.hasOwn(current, id) &&
        (!skipRestore || id === "autoSave" || id === "autoLoad") &&
        h.SetValue(current[id], true)
      ))
        h.SetValue(cfg.Default, true);
      return h;
    };
    w.Release = (node) => {
      for (const h of Object.values(all))
        if (node.contains(h.Element)) h.Destroy();
    };
  }
  ExodusCore.states = states;
})(ExodusCore);
