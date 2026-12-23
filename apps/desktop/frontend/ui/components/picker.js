(({ el, button, call, clamp }) => {
  function rgb(h, s, v) {
    return [5, 3, 1].map((n) => {
      const k = (n + h / 60) % 6;
      return Math.round(255 * v * (1 - s * clamp(Math.min(k, 4 - k), 0, 1)));
    });
  }
  const hex = (values) =>
    "#" +
    values
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  const parse = (value) =>
    value.match(/[0-9a-f]{2}/gi).map((n) => parseInt(n, 16));

  ExodusCore.controls.Colorpicker = ({ w, slot, cfg, get, set }) => {
    const valid = (v) => /^#[a-f0-9]{6}$/i.test(v);
    const swatch = button(slot, cfg.Title, null, open, "swatch");
    function open() {
      const initial = cfg.Current?.() || get();
      let h = 0,
        s = 0,
        v = 1,
        draft = initial;
      w.Dialog({
        Title: cfg.Title || "Escolher cor",
        Ok: "Aplicar",
        Build(d) {
          d.classList.add("picker");
          const area = el("div", "spectrum", d);
          const point = el("i", "cursor", area);
          const hue = el("input", "hue", d);
          hue.type = "range";
          hue.max = 360;
          hue.step = "0.1";
          hue.setAttribute("aria-label", "Matiz");
          const fields = el("div", "channels", d);
          const make = (name, max) => {
            const label = el("label", "", fields, name);
            const input = el("input", "field", label);
            input.required = true;
            if (max) {
              input.type = "number";
              input.max = max;
              input.min = 0;
            } else {
              input.maxLength = 7;
              input.pattern = "#?[a-fA-F0-9]{6}";
            }
            return input;
          };
          const code = make("HEX");
          const channels = ["R", "G", "B"].map((n) => make(n, 255));
          const preview = el("div", "comparison", d);
          const old = button(
            preview,
            "Voltar à cor inicial",
            null,
            () => read(initial),
            "sample",
          );
          old.style.backgroundColor = initial;
          const next = el("span", "sample", preview);
          const info = el("span", "values", preview);
          const history = el("div", "recent", d);
          for (const color of w.colorHistory || []) {
            button(
              history,
              color,
              null,
              () => read(color),
              "sample",
            ).style.backgroundColor = color;
          }
          function draw() {
            const values = rgb(h, s, v);
            draft = hex(values);
            code.value = draft;
            channels.forEach((field, i) => (field.value = values[i]));
            hue.value = h;
            area.style.setProperty("--tone", "hsl(" + h + " 100% 50%)");
            point.style.left = s * 100 + "%";
            point.style.top = (1 - v) * 100 + "%";
            next.style.backgroundColor = draft;
            next.title = draft;
            info.textContent =
              "HSV  " +
              Math.round(h) +
              "°  " +
              Math.round(s * 100) +
              "%  " +
              Math.round(v * 100) +
              "%";
          }
          function read(color) {
            const [r, g, b] = parse(color);
            const high = Math.max(r, g, b),
              delta = high - Math.min(r, g, b);
            if (delta)
              h =
                ((high === r
                  ? (g - b) / delta
                  : high === g
                    ? 2 + (b - r) / delta
                    : 4 + (r - g) / delta) *
                  60 +
                  360) %
                360;
            s = high ? delta / high : 0;
            v = high / 255;
            draw();
          }
          code.oninput = () => {
            if (code.validity.valid) read(code.value);
          };
          for (const input of channels)
            input.oninput = () => {
              if (channels.every((n) => n.validity.valid))
                read(hex(channels.map((n) => +n.value)));
            };
          hue.oninput = () => {
            h = +hue.value;
            draw();
          };
          const move = (e) => {
            if (!area.hasPointerCapture(e.pointerId)) return;
            const box = area.getBoundingClientRect();
            s = clamp((e.clientX - box.left) / box.width, 0, 1);
            v = 1 - clamp((e.clientY - box.top) / box.height, 0, 1);
            draw();
          };
          area.onpointerdown = (e) => {
            if (!e.isPrimary || e.button) return;
            area.setPointerCapture(e.pointerId);
            move(e);
          };
          area.onpointermove = move;
          read(initial);
        },
        Callback() {
          set(draft);
          call(cfg.OnApply, draft);
          w.colorHistory = [
            ...new Set([draft, initial, ...(w.colorHistory || [])]),
          ].slice(0, 8);
        },
      });
    }
    return {
      main: swatch,
      defaults: { Default: "#8F71F7" },
      normalize: (v) => (valid(v) ? v.toUpperCase() : null),
      draw(v) {
        swatch.style.backgroundColor = v;
        swatch.title = v;
      },
    };
  };
})(ExodusCore);
