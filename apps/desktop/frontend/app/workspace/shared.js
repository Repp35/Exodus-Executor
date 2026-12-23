(({ el, icon, label }) => {
    function input(parent, placeholder, id) {
      const n = el("div", "searchBar", parent);
      icon(n, "search");
      const i = label(el("input", "", n), placeholder);
      i.type = "search";
      i.placeholder = placeholder;
      i.id = id;
      i.autocomplete = "off";
      return i;
    }
    const cache = new WeakMap();
    function match(t, q) {
      q = q.trim().toLocaleLowerCase();
      if (!q) return true;
      // Cache metadata and small scripts only; never permanently duplicate
      // the source of every large script merely because the user searched.
      const source = typeof t.text === "string" ? t.text : "";
      const values = [t.name, t.desc, t.game, source.length <= 8192 ? source : null];
      let entry = cache.get(t);
      if (!entry || values.some((value, i) => value !== entry.values[i])) {
        entry = { values, text: values.filter(Boolean).join(" ").toLocaleLowerCase() };
        cache.set(t, entry);
      }
      return entry.text.includes(q) || (source.length > 8192 && source.toLocaleLowerCase().includes(q));
    }
    function scriptName(value) {
      let name = String(value).trim();
      if (!name || /[\\/:*?"<>|\x00-\x1f]/.test(name)) return null;
      if (!/\.(luau|lua|txt)$/i.test(name)) name += ".luau";
      const stem = name.replace(/\.(luau|lua|txt)$/i, "").trim();
      if (!stem || /^[. ]+$/.test(stem) || stem.endsWith(".") ||
          /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) || name.length > 105) return null;
      return name;
    }
  ExodusExecutor.workspaceHelpers = { input, match, scriptName };
})(ExodusCore);
