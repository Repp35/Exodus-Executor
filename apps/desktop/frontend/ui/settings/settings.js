(() => {
  ExodusCore.manifestBuilder = (w, actions = {}) => {
    function build(parent, components, defaults = null) {
      for (const c of components || []) {
        const opts = {
          Title: c.title,
          Description: c.description,
          Default: c.default,
          Min: c.min,
          Max: c.max,
          Step: c.step,
          Suffix: c.suffix,
          Values: c.values,
          Aliases: c.aliases,
          Text: c.text,
          Persist: c.persist,
          Config: c.config,
        };
        if (defaults) {
          opts.Persist = false;
          opts.Config = false;
          if (Object.hasOwn(defaults, c.id))
            opts.Default = defaults[c.id];
        }
        if (c.type === "keybind" && defaults) opts.FunctionKey = true;
        if (c.action && actions[c.action] && c.type !== "stepper")
          opts.Callback = actions[c.action];
        if (c.type === "stepper" && c.action === "setNavLimit")
          opts.Callback = actions.setNavLimit;
        if (c.id === "accentColor") {
          opts.Current = () =>
            getComputedStyle(w.Root).getPropertyValue("--accent").trim();
          opts.OnApply = () => w.Options.theme.SetValue("Personalizado");
        }
        switch (c.type) {
          case "section":
            build(parent.AddSection(c.title), c.components, defaults);
            break;
          case "row":
            build(parent.AddRow(), c.components, defaults);
            break;
          case "group": {
            const g = parent.AddGroup(c.id, { Title: c.title });
            build(g, c.components, defaults);
            break;
          }
          case "number":
            parent.AddNumber(c.id, opts);
            break;
          case "rate":
            parent.AddRate(c.id, opts);
            break;
          case "toggle":
            parent.AddToggle(c.id, opts);
            break;
          case "checkbox":
            parent.AddCheckbox(c.id, opts);
            break;
          case "slider":
            parent.AddSlider(c.id, opts);
            break;
          case "stepper":
            parent.AddStepper(c.id, opts);
            break;
          case "input":
            parent.AddInput(c.id, opts);
            break;
          case "dropdown":
            parent.AddDropdown(c.id, opts);
            break;
          case "colorpicker":
            parent.AddColorpicker(c.id, opts);
            break;
          case "button":
            parent.AddButton(c.id, opts);
            break;
          case "readout":
            parent.AddReadout(c.id, opts);
            break;
          case "progressbar":
            parent.AddProgressBar(c.id, opts);
            break;
          case "keybind":
            parent.AddKeybind(c.id, opts);
            break;
          case "segmented":
            parent.AddSegmented(c.id, opts);
            break;
          case "label":
            parent.AddLabel(c.id, opts);
            break;
          case "paragraph":
            parent.AddParagraph(c.id, opts);
            break;
          case "display":
            parent.AddDisplay(c.id, opts);
            break;
          case "alert":
            parent.AddAlert(c.id, opts);
            break;
          default:
            console.warn("[ExodusUi] componente desconhecido no manifesto:", c);
        }
      }
    }

    return build;
  };
})();
