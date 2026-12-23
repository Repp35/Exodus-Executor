(({ el, icon, button, call, warn, storage, spec }) => {
  function container(w, root) {
    const obj = {
      Element: root,
      Window: w,
      Destroy() {
        w.Release(root);
        root.remove();
      },
      SetVisible(v) {
        root.hidden = !v;
      },
      SetFilter(q) {
        for (const n of root.children)
          if (!n.matches("h3"))
            n.hidden = !n.textContent.toLowerCase().includes(q.toLowerCase());
      },
      AddSection(title) {
        const n = el("section", "section stack", root);
        if (title) el("h3", "", n, title);
        return container(w, n);
      },
      AddRow() {
        return container(w, el("div", "row", root));
      },
      AddPair() {
        return container(w, el("div", "row pair", root));
      },
      AddGroup(id, cfg) {
        if (w.Options[id]) return warn("Grupo repetido", id);
        const n = el("section", "group", root);
        n.id = id;
        const b = button(
            n,
            cfg.Title,
            null,
            () => h.SetValue(!h.Value),
            "ghead",
            cfg.Title,
          ),
          arrow = icon(b, "chevron", "chev");
        const body = el("div", "fold", n),
          inner = el("div", "gbody stack", body);
        body.hidden = true;
        const h = w.Bind(
          id,
          { Default: false, Config: false, ...cfg },
          n,
          (v, init) => {
            b.setAttribute("aria-expanded", v);
            w.Motion.fold(body, arrow, v, init);
          },
          Boolean,
        );
        const c = container(w, inner);
        h.Title = b.firstChild;
        for (const k of Object.keys(c)) if (!(k in h)) h[k] = c[k];
        return h;
      },
      AddSpacer(size) {
        const n = el("div", "spacer", root);
        n.style.height = Math.min(400, Math.max(0, size)) + "px";
        return n;
      },
      AddDivider() {
        return el("hr", "divider", root);
      },
      AddCustom(build) {
        const n = el("div", "custom", root);
        call(build, n, w);
        return container(w, n);
      },
    };
    for (const type of Object.keys(ExodusCore.controls))
      obj["Add" + type] = (id, cfg = {}) => {
        if (!id || w.Options[id]) return warn("Id repetido ou vazio", id);
        if (
          ["Dropdown", "Segmented"].includes(type) &&
          (!Array.isArray(cfg.Values) || !cfg.Values.length)
        )
          return warn("Lista vazia", id);
        if (
          ["Number", "Slider", "Stepper"].includes(type) &&
          ((cfg.Max ?? 100) <= (cfg.Min ?? 0) || (cfg.Step ?? 1) <= 0)
        )
          return warn("Intervalo inválido", id);
        const card = el("div", "card type-" + type, root),
          line = el("div", "cardline", card),
          labels = el("div", "texts", line),
          title = el("div", "ctitle", labels, cfg.Title || id);
        if (cfg.Centered) card.classList.add("center");
        if (cfg.Description) el("div", "cdesc", labels, cfg.Description);
        const slot = el("div", "control", line);
        const parts = ExodusCore.controls[type]({
          card,
          line,
          slot,
          cfg,
          w,
          set: (v) => h.SetValue(v),
          get: () => h.Value,
        });
        const h = w.Bind(
          id,
          { ...parts.defaults, ...cfg },
          card,
          parts.draw,
          parts.normalize,
        );
        h.Title = type === "Button" && !cfg.Text ? parts.main.lastChild : title;
        if (parts.main) parts.main.setAttribute("aria-label", cfg.Title || id);
        if (cfg.Enabled === false) h.SetEnabled(false);
        if (cfg.Locked) h.SetLocked(true);
        h.AddChildren = (always = false) => {
          const key = always ? "fixed" : "folding";
          if (h[key]) return h[key];
          if (!always && w.Options[id + ".expanded"])
            return warn("Id ocupado", id + ".expanded");
          const panel = el("div", always ? "always" : "fold", card);
          if (always) line.after(panel);
          const inner = el("div", "children stack", panel);
          if (!always) {
            panel.hidden = true;
            const b = button(
                line,
                "Expandir",
                null,
                () => opt.SetValue(!opt.Value),
                "expand",
              ),
              a = icon(b, "chevron", "chev");
            const opt = w.Bind(
              id + ".expanded",
              { Default: false, Config: false },
              b,
              (v, init) => {
                b.setAttribute("aria-expanded", v);
                w.Motion.fold(panel, a, v, init);
              },
              Boolean,
            );
          }
          if (card.classList.contains("locked")) h.SetLocked(true);
          return (h[key] = container(w, inner));
        };
        return h;
      };
    return obj;
  }
  Object.assign(ExodusCore, { container });
})(ExodusCore);
