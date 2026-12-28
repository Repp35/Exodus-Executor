(({ el, label, spec, warn }) => {
  const base = new URL("../assets/", document.currentScript.src);
  const catalog = new Set([
    "home",
    "commands",
    "settings",
    "information",
    "folder",
    "save",
    "play",
    "link",
    "github",
    "edit",
    "minimize",
    "maximize",
    "close",
    "chevron",
  ]);
  const assets = new Map();
  const register = (id, config) => {
    if (!id || !config?.Source || assets.has(id))
      return warn("Asset inválido ou repetido", id);
    assets.set(id, config);
  };
  for (const id of catalog)
    register(id, {
      Source: new URL("catalog/" + id + "-white.png", base),
      Recolorable: true,
      White: true,
    });
  // Local SVG color filters keep the exact palette color and source alpha.
  const ns = "http://www.w3.org/2000/svg";
  const defsSvg = document.createElementNS(ns, "svg");
  defsSvg.setAttribute("aria-hidden", "true");
  defsSvg.style.cssText =
    "position:absolute;width:0;height:0;pointer-events:none";
  const defs = document.createElementNS(ns, "defs");
  defsSvg.append(defs);
  for (const [id, color] of Object.entries({
    "exodus-tint-blue": "#D6E4FF",
    "exodus-tint-pink": "#F3C9DE",
  })) {
    const filter = document.createElementNS(ns, "filter");
    filter.id = id;
    filter.setAttribute("color-interpolation-filters", "sRGB");
    const paint = document.createElementNS(ns, "feFlood");
    paint.setAttribute("flood-color", color);
    const mask = document.createElementNS(ns, "feComposite");
    mask.setAttribute("in2", "SourceAlpha");
    mask.setAttribute("operator", "in");
    filter.append(paint, mask);
    defs.append(filter);
  }
  document.body.append(defsSvg);
  // Decode both theme images before the animation can reveal them.
  for (const file of [
    "ghost-logo.webp",
    "themes/ghost-kawaii.webp",
    "themes/natsuki-kawaii.webp",
  ]) {
    const img = new Image();
    img.src = new URL(file, base).href;
    img.decode?.().catch(() => {});
  }
  register("ghost", {
    Source: new URL("ghost-logo.webp", base),
    ThemeSources: {
      Kawaii: new URL("themes/ghost-kawaii.webp", base),
    },
  });
  function setImage(img, id, theme) {
    const asset = assets.get(id);
    const original = asset?.Source || new URL("icons/" + id + ".svg", base);
    const variant = asset?.ThemeSources?.[theme];
    const source = variant || original;
    if (img.src === String(source)) return;
    img.onerror = () => {
      if (variant && img.src === String(variant)) {
        img.src = original;
        return;
      }
      img.onerror = null;
      if (id === "ghost") img.src = new URL("ghost-fallback.svg", base);
      else {
        warn("Ícone indisponível", id);
        (img.closest(".asset") || img).remove();
      }
    };
    img.src = source;
  }
  function icon(parent, id, cls = "") {
    const asset = assets.get(id);
    const tinted = !asset || (asset.Recolorable && asset.White);
    const frame = tinted ? el("i", "asset tint " + cls, parent) : null;
    if (frame) frame.setAttribute("aria-hidden", "true");
    const img = el(
      "img",
      frame ? "asset-source" : "asset " + cls,
      frame || parent,
    );
    img.alt = "";
    img.draggable = false;
    if (asset?.ThemeSources) img.dataset.themeAsset = id;
    setImage(img, id, parent.closest(".window")?.dataset.theme);
    return frame || img;
  }
  function button(parent, title, id, fn, cls = "btn", text = "") {
    const b = label(el("button", cls, parent), title);
    b.type = "button";
    if (id) icon(b, id);
    if (text) el("span", "", b, text);
    if (fn) b.addEventListener("click", fn);
    return b;
  }
  const themes = new Map([["Ghost Inc", {}]]);
  for (const [name, accent] of Object.entries({
    Kawaii: "#c88caa",
    Escuro: "#d0d0d0",
    Claro: "#4b4b4b",
  }))
    themes.set(name, { accent });
  function create(name, tokens) {
    if (!name || themes.has(name)) return warn("Tema repetido");
    const t = {};
    for (const [k, v] of Object.entries(tokens || {}))
      if (
        [
          "accent",
          "panel",
          "surface",
          "text",
          "muted",
          "outline",
          "readout",
          "field",
          "button",
        ].includes(k) &&
        CSS.supports("color", v)
      )
        t[k] = v;
    themes.set(name, t);
    return t;
  }
  const themeName = (name) => (name === "Exodus" ? "Ghost Inc" : name);
  function apply(root, name) {
    name = themeName(name);
    if (!themes.has(name)) return warn("Tema desconhecido", name);
    for (const key of root.__themeKeys || [])
      root.style.removeProperty("--" + key);
    root.dataset.theme = name;
    const t = themes.get(name);
    root.__themeKeys = Object.keys(t);
    for (const [k, v] of Object.entries(t)) root.style.setProperty("--" + k, v);
    for (const img of root.querySelectorAll("[data-theme-asset]"))
      setImage(img, img.dataset.themeAsset, name);
    return true;
  }
  for (const [key, value] of Object.entries(spec.sizes))
    document.documentElement.style.setProperty("--" + key, value + "px");
  Object.assign(ExodusCore, {
    icon,
    button,
    register,
    create,
    apply,
    themeName,
    hasTheme: (name) => themes.has(themeName(name)),
  });
})(ExodusCore);
