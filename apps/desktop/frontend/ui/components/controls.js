/* Controles: só estrutura e comportamento. O acabamento visual (contorno,
   raio, fundo, hover/pressionado/foco/desligado) é o mesmo para todos e vive
   na folha ui/styles/components.css — o slider, por exemplo,
   só expõe o preenchimento via --fill (draw) e o resto vem de lá. */
(({ el, button, icon, call, clamp, spec }) => {
  const controls = (ExodusCore.controls = {});
  for (const kind of ["Toggle", "Checkbox"])
    controls[kind] = ({ slot, w, set, get }) => {
      const toggle = kind === "Toggle",
        b = button(
          slot,
          "",
          null,
          () => set(!get()),
          toggle ? "toggle" : "checkbox",
        ),
        mark = el("i", toggle ? "thumb" : "mark", b, "");
      if (!toggle) icon(mark, "check");
      b.role = toggle ? "switch" : "checkbox";
      return {
        main: b,
        defaults: { Default: false },
        normalize: (v) => (typeof v === "boolean" ? v : null),
        draw(v, init) {
          b.setAttribute("aria-checked", v);
          b.classList.toggle("on", v);
          const attrs = toggle
            ? { x: v ? 22 : 0 }
            : { scale: v ? 1 : 0.75, opacity: v ? 1 : 0 };
          w.Motion.to(mark, attrs, init ? 0 : spec.control, v);
        },
      };
    };
  function number(cfg) {
    const { Min = 0, Max = 100, Step = 1 } = cfg;
    return (v) =>
      Number.isFinite(+v) && Step > 0
        ? clamp(
            +(Min + Math.round((v - Min) / Step) * Step).toFixed(8),
            Min,
            Max,
          )
        : null;
  }
  controls.Slider = ({ card, slot, cfg, set }) => {
    const val = el("output", "slider-val", slot),
      range = el("input", "slider", card);
    Object.assign(range, {
      type: "range",
      min: cfg.Min ?? 0,
      max: cfg.Max ?? 100,
      step: cfg.Step ?? 1,
    });
    range.oninput = () => set(+range.value);
    return {
      main: range,
      defaults: { Default: +range.min },
      normalize: number(cfg),
      draw(v) {
        range.value = v;
        val.textContent = v + (cfg.Suffix || "");
        range.style.setProperty(
          "--fill",
          ((v - range.min) / (range.max - range.min || 1)) * 100 + "%",
        );
      },
    };
  };
  for (const type of ["Input", "Number", "Stepper"])
    controls[type] = ({ slot, cfg, set, get }) => {
      const step = type === "Stepper",
        numeric = type !== "Input";
      let minus, plus;
      if (step)
        minus = button(
          slot,
          "Diminuir",
          null,
          () => set(get() - (cfg.Step || 1)),
          "btn",
          "−",
        );
      const field = el("input", "field", slot);
      field.placeholder = cfg.Placeholder || "";
      if (numeric) {
        field.type = "number";
        field.min = cfg.Min ?? 0;
        field.max = cfg.Max ?? 100;
        field.step = cfg.Step ?? 1;
      }
      field.oninput = () => {
        if (!numeric) set(field.value);
      };
      field.onchange = () => {
        if (numeric) {
          if (field.value !== "") set(+field.value);
          field.value = get();
        }
      };
      if (step)
        plus = button(
          slot,
          "Aumentar",
          null,
          () => set(get() + (cfg.Step || 1)),
          "btn",
          "+",
        );
      return {
        main: field,
        defaults: { Default: numeric ? +field.min : "" },
        normalize: numeric ? number(cfg) : String,
        draw(v) {
          field.value = v;
          if (step) {
            minus.disabled = v <= +field.min;
            plus.disabled = v >= +field.max;
          }
        },
      };
    };
  controls.Keybind = ({ w, slot, cfg, get, set }) => {
    const b = button(
      slot,
      "",
      null,
      () => {
        w.Capture?.(null);
        b.textContent = "Pressione…";
        w.OnShortcutCapture?.(true);
        b.classList.add("capturing");
        w.Capture = (code) => {
          w.Capture = null;
          w.OnShortcutCapture?.(false);
          b.classList.remove("capturing");
          if (code && code !== "Escape") {
            if (
              Object.values(w.Options).some(
                (o) =>
                  o.Element.classList.contains("type-Keybind") &&
                  o.Value === code &&
                  o.Element !== b.closest(".card"),
              )
            )
              w.Notify("Atalho em uso", "Escolha outra tecla.", "warn");
            else if (!set(code))
              w.Notify(
                "Atalho inválido",
                "Escolha uma tecla F1–F12, exceto F2.",
                "warn",
              );
          }
          b.textContent = display(get());
        };
      },
      "btn keybind",
    );
    const display = (v) =>
      String(v).replace("ControlLeft", "LeftControl").replace(/^Key/, "");
    b.onblur = () => w.Capture?.(null);
    return {
      main: b,
      defaults: { Default: "F5" },
      normalize: (v) => {
        if (!cfg.FunctionKey) return String(v);
        if (!/^F(?:[1-9]|1[0-2])$/.test(v) || v === "F2") return null;
        if (
          Object.values(w.Options).some(
            (o) =>
              o.Element !== b.closest(".card") &&
              o.Element.classList.contains("type-Keybind") &&
              o.Value === v,
          )
        )
          return null;
        return v;
      },
      draw(v) {
        b.textContent = display(v);
      },
    };
  };
  for (const type of ["Dropdown", "Segmented", "Rate", "RateSelector"])
    controls[type] = ({ slot, w, cfg, set, get }) => {
      const stars = type.startsWith("Rate"),
        list = stars ? [1, 2, 3, 4, 5] : cfg.Values || [],
        multi = !!cfg.Multi;
      const change = (v) => {
        if (!multi) return set(v);
        const s = new Set(get());
        s.has(v) ? s.delete(v) : s.add(v);
        set([...s]);
      };
      const defaults = { Default: multi ? [] : list[0] };
      const normalize = (v) => {
        if (
          !multi &&
          typeof v === "string" &&
          cfg.Aliases &&
          Object.hasOwn(cfg.Aliases, v)
        )
          v = cfg.Aliases[v];
        return multi
          ? Array.isArray(v)
            ? [...new Set(v.filter((i) => list.includes(i)))]
            : null
          : list.includes(v)
            ? v
            : null;
      };
      if (type === "Dropdown") {
        const b = button(
          slot,
          "",
          null,
          () =>
            w.Menu(
              b,
              list.map((v) => [
                v,
                () => change(v),
                null,
                multi ? get().includes(v) : get() === v,
              ]),
            ),
          "btn dropdown",
        );
        const text = el("span", "", b);
        icon(b, "chevron", "chev");
        return {
          main: b,
          defaults,
          normalize,
          draw(v) {
            text.textContent = multi ? v.join(", ") || "Selecionar" : v;
          },
        };
      }
      const group = el("div", stars ? "stars" : "segmented", slot);
      const indicator =
        !stars && !multi ? el("i", "selectionBar", group) : null;
      if (indicator) group.classList.add("sliding");
      const buttons = list.map((v) =>
        button(
          group,
          String(v),
          stars ? "star" : null,
          () => change(v),
          "segment",
          stars ? "" : v,
        ),
      );
      return {
        defaults,
        normalize,
        draw(v, init) {
          if (indicator) {
            const index = list.indexOf(v);
            indicator.style.width =
              "calc((100% - " +
              (4 + 2 * (list.length - 1)) +
              "px) / " +
              list.length +
              ")";
            w.Motion.to(
              indicator,
              { xPercent: index * 100, x: index * 2, ease: "power3.out" },
              init ? 0 : 0.32,
            );
          }
          buttons.forEach((b, i) => {
            const on = stars
              ? list[i] <= v
              : multi
                ? v.includes(list[i])
                : v === list[i];
            if (stars) {
              b.replaceChildren();
              icon(b, on ? "star-on" : "star");
            }
            b.setAttribute("aria-pressed", on);
            b.classList.toggle("on", on);
          });
        },
      };
    };
  controls.Button = ({ slot, cfg, set, get, line }) => {
    const b = button(
      slot,
      cfg.Title,
      cfg.Icon || null,
      () => set(get() + 1),
      "btn",
      cfg.Text || cfg.Title,
    );
    if (!cfg.Text) {
      line.querySelector(".texts").hidden = true;
      b.classList.add("wide");
    }
    return {
      main: b,
      defaults: { Default: 0, Persist: false },
      normalize: Number,
    };
  };
  controls.ProgressBar = ({ card, slot }) => {
    const bar = el("div", "progress", card),
      fill = el("i", "", bar);
    return {
      defaults: { Default: 0, Persist: false },
      normalize: number({}),
      draw(v) {
        fill.style.width = v + "%";
        slot.textContent = v + "%";
      },
    };
  };
  for (const type of ["Readout", "Display", "Label", "Paragraph", "Alert"])
    controls[type] = ({ slot, card, cfg }) => {
      if (type === "Alert") card.classList.add(cfg.Kind || "info");
      const val = el("span", type === "Readout" ? "readonly" : "display", slot);
      return {
        defaults: { Default: "", Persist: false },
        normalize: String,
        draw(v) {
          val.textContent = v;
          val.title = v;
          slot.hidden = !v;
        },
      };
    };
})(ExodusCore);
