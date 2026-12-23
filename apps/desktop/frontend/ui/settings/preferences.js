(({ storage }) => {
  ExodusCore.applyUIPreferences = (w) => {
    const accent = w.Options.accentColor,
      themes = w.Options.theme,
      anim = w.Options.anims,
      opacity = w.Options.opacity,
      name = w.Options.cfgName,
      debug = w.Options.debug,
      limit = w.Options.navLimit,
      autoSave = w.Options.autoSave,
      autoLoad = w.Options.autoLoad;

    const glassRevision = w.Name + ".glassRevision";
    if (storage.get(glassRevision, 0) < 2) {
      if (opacity.Value === 62) opacity.SetValue(70);
      storage.set(glassRevision, 2);
    }
    const systemTheme = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const custom = themes.Value === "Personalizado";
      w.SetTheme(
        custom
          ? "Ghost Inc"
          : themes.Value === "Sistema"
            ? systemTheme.matches
              ? "Escuro"
              : "Claro"
            : themes.Value,
        custom ? accent.Value : undefined,
      );
      const color = getComputedStyle(w.Root)
        .getPropertyValue("--accent")
        .trim();
      const swatch = accent.Element.querySelector(".swatch");
      swatch.style.backgroundColor = color;
      swatch.title = color;

      w.Root.style.setProperty("--alpha", opacity.Value / 100);
    };
    systemTheme.addEventListener(
      "change",
      () => {
        if (themes.Value === "Sistema") apply();
      },
      { signal: w.signal },
    );
    themes.OnChanged(apply);
    accent.OnChanged(() => {
      if (themes.Value === "Personalizado") apply();
      else themes.SetValue("Personalizado");
    });

    opacity.OnChanged(v => w.Root.style.setProperty("--alpha", v / 100));
    anim.OnChanged((v) => w.Motion.enable(v));
    apply();
    w.Motion.enable(anim.Value);
    w.SetNavLimit(limit.Value);
    limit.OnChanged(v => w.SetNavLimit(v));
    const track = (id, fn) => {
      fn(w.Options[id].Value);
      w.Options[id].OnChanged(fn);
    };
    track("uiScale", (v) => {
      w.Root.style.setProperty("--ui-scale", v / 100);
      w.SetNavLimit(limit.Value);
    });
    track("blurStrength", (v) => {
      w.Root.style.setProperty("--glass-radius", v * 0.22 + "px");
      w.Root.style.setProperty("--blur-strength", v / 100);
    });
    track("animationSpeed", (v) => w.Motion.setSpeed(v / 100));
    // O valor do auto save/load tem que ficar guardado mesmo com o auto
    // save desligado: o w.persist grava uma vez quando o toggle muda.
    autoSave.OnChanged((v) => {
      if (!v) w.persist(true);
    });
    autoLoad.OnChanged(() => w.persist(true));

    for (const h of Object.values(w.Options))
      if (h.Config || h === name)
        h.OnChanged(() => {
          if (debug.Value) console.debug("[Exodus]", h.Id, h.Value);
        });
  };
})(ExodusCore);
