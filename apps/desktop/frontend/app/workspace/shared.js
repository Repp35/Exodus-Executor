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
    function match(t, q) {
      return [t.name, t.desc, t.text, t.game]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase()
        .includes(q.trim().toLocaleLowerCase());
    }
  ExodusExecutor.workspaceHelpers = { input, match };
})(ExodusCore);
