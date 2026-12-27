(({ el, button, manifestLeaves }) => {
  ExodusExecutor.settings = async (w, t) => {
    const manifest = (await ExodusCore.loadUIManifest()) || window.ExodusUIManifest;
    const page = t.Element;
    page.classList.add("settings");
    const rail = el("div", "categories", page);
    const area = el("div", "configArea", page);
    const categories = new Map();
    const storage = ExodusExecutor.storageSettings(w);
    const actions = { ...ExodusCore.profileActions(w, manifest), ...storage.actions };
    const build = ExodusCore.manifestBuilder(w, actions);
    let selected;
    const scrollPositions = new Map();
    function show(name) {
      if (!categories.has(name) || name === selected) return;
      if (selected) scrollPositions.set(selected, area.scrollTop);
      selected = name;
      for (const [key, { b, body }] of categories) {
        const active = key === name;
        b.classList.toggle("selected", active);
        b.setAttribute("aria-pressed", String(active));
        body.hidden = !active;
        if (active) w.Motion.page(body);
      }
      area.scrollTop = scrollPositions.get(name) || 0;
    }
    function group(title, sections, defaults = null) {
      const nav = el("div", "categoryGroup", rail);
      el("div", "categoryLabel", nav, title);
      for (const s of sections) {
        const b = button(nav, s.name, s.icon, () => show(s.name), "category", s.name);
        const parent = t.AddSection();
        const body = parent.Element;
        body.classList.add("settingsCategory");
        body.dataset.category = s.name;
        area.append(body);
        categories.set(s.name, { b, body });
        build(parent, s.components, defaults);
      }
    }
    group("Interface", manifest.sections);
    group("Executor", w.ExecutorManifest.sections, w.ExecutorPreferences);
    w.ShowConfigSection = show;
    for (const c of manifestLeaves(w.ExecutorManifest)) {
      if (c.available === false) w.Options[c.id]?.SetEnabled(false);
      if (c.persist === false) continue;
      const h = w.Options[c.id];
      w.ExecutorPreferences[c.id] = h.Value;
      h.OnChanged(value => {
        w.ExecutorPreferences[c.id] = value;
        w.SaveExecutorPreferences();
      });
    }
    w.UIOptionIds = new Set(manifestLeaves(manifest).map(c => c.id).filter(Boolean));
    ExodusCore.applyUIPreferences(w);
    ExodusExecutor.applyExecutorPreferences(w);
    storage.mount();
    show("Aparência");
  };
})(ExodusCore);
