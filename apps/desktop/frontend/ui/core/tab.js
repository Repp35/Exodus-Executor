(({ button, container, el, warn, spec }) => {
  ExodusCore.tabs = (w, nav, pages) => {
    const tabs = (w.Tabs = new Map());
    let limit = spec.navLimit;
    w.SetNavLimit = (v) => {
      limit = Math.max(1, v);
      const rows = [...nav.children].filter((n) => !n.hidden);
      nav.style.maxWidth =
        rows.length > limit
          ? rows.slice(0, limit).reduce((s, n) => s + n.offsetWidth + 6, 0) +
            "px"
          : "";
    };
    w.SelectTab = (id) => {
      const next = tabs.get(id);
      if (!next || next.Button.hidden) return false;
      if (w.Active === id) return true;
      w.CloseMenu();
      const previous = tabs.get(w.Active)?.Element;
      for (const [key, t] of tabs) {
        t.Button.classList.toggle("active", key === id);
        t.Button.setAttribute("aria-selected", key === id);
      }
      w.Active = id;
      w.SetNavLimit(limit);
      next.Button.scrollIntoView({ block: "nearest", inline: "nearest" });
      w.Motion.switchPage(next.Element, previous, [...tabs.values()].map(t => t.Element));
      next.OnShow?.();
      return true;
    };
    w.AddTab = (id, { Title = id, Icon } = {}) => {
      if (!id || tabs.has(id)) return warn("Aba inválida", id);
      const b = button(nav, Title, Icon, () => w.SelectTab(id), "tab", Title);
      b.dataset.page = id;
      b.role = "tab";
      const n = el("div", "page", pages);
      n.id = "page-" + id;
      n.hidden = true;
      n.role = "tabpanel";
      b.setAttribute("aria-controls", n.id);
      const t = container(w, n);
      t.Button = b;
      tabs.set(id, t);
      const remove = t.Destroy;
      t.SetVisible = (v) => {
        b.hidden = !v;
        if (!v && w.Active === id) {
          w.Active = null;
          n.hidden = true;
        }
        if (!w.Active)
          w.SelectTab([...tabs.keys()].find((k) => !tabs.get(k).Button.hidden));
        w.SetNavLimit(limit);
      };
      t.Destroy = () => {
        t.SetVisible(false);
        tabs.delete(id);
        b.remove();
        remove();
      };
      w.SetNavLimit(limit);
      if (!w.Active) w.SelectTab(id);
      return t;
    };
    w.AddConfigTab = (id = "config", options = {}) => {
      const t = w.AddTab(id, { Title: "Config", Icon: "settings", ...options });
      if (!t || options.Custom) return t;
      const s = t.AddSection("Configuração"),
        p = options.IdPrefix || id;
      const file = options.FileName || "default";
      if (options.SaveButton !== false)
        s.AddButton(p + ".save", {
          Title: "Salvar",
          Callback: () => w.SaveConfig(file),
        });
      if (options.LoadButton !== false)
        s.AddButton(p + ".load", {
          Title: "Carregar",
          Callback: () => w.LoadConfig(file),
        });
      if (options.Appearance !== false)
        t.AddSection("Aparência").AddColorpicker(p + ".accent", {
          Title: "Cor do tema",
          Callback: (v) => w.SetAccent(v),
        });
      if (w.Options[p + ".accent"]) w.SetAccent(w.Options[p + ".accent"].Value);
      return t;
    };
    w.AddInfoTab = (id = "info", options = {}) => {
      const t = w.AddTab(id, {
        Title: "Info",
        Icon: "information",
        ...options,
      });
      if (!t || options.Custom) return t;
      const s = t.AddSection("Sobre");
      for (const [name, v] of Object.entries(
        options.Fields || { Nome: w.Name, Versão: w.Version },
      ))
        s.AddDisplay(id + "." + name, { Title: name, Default: v });
      return t;
    };
  };
})(ExodusCore);
