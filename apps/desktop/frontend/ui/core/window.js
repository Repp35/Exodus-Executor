(({ el, icon, button, label, spec: S, clamp, apply }) => {
  function edges(r) {
    for (const side of ["n", "e", "s", "w", "ne", "nw", "sw", "se"]) {
      const n = el("div", "edge " + side, r);
      n.dataset.edge = side;
      if (side === "se") {
        n.id = "resize-grip";
        for (let i = 0; i < 3; i++) el("i", "", n);
      }
    }
  }
  function geometry(w, bar, max, cfg) {
    const r = w.Root;
    let rect, previous, drag;
    const bounds = () => {
      let x = Math.max(0, Math.min(S.margin, (innerWidth - S.minW) / 2)),
        y = Math.max(0, Math.min(S.margin, (innerHeight - S.minH) / 2));
      return { x, y, width: innerWidth - x * 2, height: innerHeight - y * 2 };
    };
    function fit(box, center = false) {
      if (r.classList.contains("viewport")) return;
      const a = bounds(),
        width = Math.min(a.width, Math.max(S.minW, box.width)),
        height = Math.min(a.height, Math.max(S.minH, box.height));
      const x = center
          ? (innerWidth - width) / 2
          : clamp(box.x, a.x, innerWidth - a.x - width),
        y = center
          ? (innerHeight - height) / 2
          : clamp(box.y, a.y, innerHeight - a.y - height);
      rect = { x, y, width, height };
      Object.assign(r.style, {
        width: width + "px",
        height: height + "px",
        left: x + "px",
        top: y + "px",
      });
      w.Motion.finishTheme();
      w.CloseMenu();
    }
    w.Maximize = () => {
      if (r.classList.contains("viewport")) {
        w.SetViewportMode(false);
        return;
      }
      if (previous) {
        fit(previous);
        previous = null;
      } else {
        previous = rect;
        fit(bounds());
      }
      label(max, previous ? "Restaurar tamanho" : "Maximizar");
      max.setAttribute("aria-pressed", !!previous);
    };
    max.onclick = w.Maximize;
    bar.ondblclick = (e) => {
      // 2 cliques rapidos e soltar = maximizar; 2 cliques segurando e
      // arrastando = mover (nao maximiza depois do arrastar).
      if (performance.now() - lastMoveAt < 400) return;
      if (!e.target.closest("button")) w.Maximize();
    };
    w.Center = () => fit(rect, true);
    fit({ width: cfg.Width || S.width, height: cfg.Height || S.height }, true);
    window.addEventListener(
      "resize",
      () => fit(previous ? bounds() : rect, true),
      { signal: w.signal },
    );
    edges(r);
    // Padrao do Windows: mover SO na topbar (titlebar); nas bordas SO
    // redimensiona. Nada de mover pela borda — o moveBand antigo saiu.
    // O clique duplo vale somente para mover a prévia.
    // 1 clique nao move nada; soltar para de mover na hora.
    let lastDown = 0,
      lastDownTarget = null,
      lastMoveAt = 0;
    const endDrag = (e) => {
      if (!drag) return;
      if (e && e.pointerId !== undefined && drag.id !== e.pointerId) return;
      const { el: t, id } = drag;
      drag = null;
      if (t && t.hasPointerCapture?.(id))
        try {
          t.releasePointerCapture(id);
        } catch {}
    };
    r.addEventListener("pointerdown", (e) => {
      if (
        r.classList.contains("viewport") ||
        previous ||
        w.Modal ||
        drag ||
        !e.isPrimary ||
        e.button ||
        e.target.closest("button,input,textarea")
      )
        return;
      const target = e.target.closest(".titlebar,.edge");
      if (!target) return;
      const now = performance.now();
      const dbl = now - lastDown < 350 && lastDownTarget === target;
      lastDown = now;
      lastDownTarget = target;
      if (!dbl && target === bar) return;
      drag = {
        ...rect,
        px: e.clientX,
        py: e.clientY,
        side: target.dataset.edge || "",
        id: e.pointerId,
        el: target,
      };
      try {
        target.setPointerCapture(e.pointerId);
      } catch {}
      e.preventDefault();
    });
    r.addEventListener("pointermove", (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const { x, y, width, height, px, py, side } = drag,
        dx = e.clientX - px,
        dy = e.clientY - py;
      if (!drag.active && dx * dx + dy * dy < S.drag * S.drag) return;
      drag.active = true;
      lastMoveAt = performance.now();
      if (!side) return fit({ x: x + dx, y: y + dy, width, height });
      const a = bounds();
      // Aumentou demais (passou do maximo): vai para tela cheia sozinho.
      // Vale para qualquer borda de redimensionar, incluindo o canto
      // inferior direito, que ajusta largura e altura ao mesmo tempo.
      if (
        (side.includes("e") && dx > 0 && e.clientX >= innerWidth - 2) ||
        (side.includes("s") && dy > 0 && e.clientY >= innerHeight - 2) ||
        (side.includes("w") && dx < 0 && e.clientX <= 2) ||
        (side.includes("n") && dy < 0 && e.clientY <= 2)
      ) {
        endDrag();
        rect = { x, y, width, height };
        w.SetViewportMode(true);
        return;
      }
      const l = side.includes("w") ? clamp(x + dx, a.x, x + width - S.minW) : x,
        t = side.includes("n") ? clamp(y + dy, a.y, y + height - S.minH) : y;
      fit({
        x: l,
        y: t,
        width: side.includes("e")
          ? Math.min(width + dx, innerWidth - a.x - x)
          : width + x - l,
        height: side.includes("s")
          ? Math.min(height + dy, innerHeight - a.y - y)
          : height + y - t,
      });
    });
    r.addEventListener("lostpointercapture", endDrag);
    window.addEventListener("blur", () => endDrag(), { signal: w.signal });
    // Soltar (mouse ou toque) para de mover na hora — sem isso o arrastar
    // ficava preso para sempre no celular, onde o lostpointercapture nem sempre dispara.
    r.addEventListener("pointerup", endDrag);
    r.addEventListener("pointercancel", endDrag);
    window.addEventListener("pointerup", endDrag, { signal: w.signal });
    window.addEventListener("pointercancel", endDrag, { signal: w.signal });
    w.SetViewportMode = (v) => {
      w.Motion.finishTheme();
      label(max, v || previous ? "Restaurar tamanho" : "Maximizar");
      max.setAttribute("aria-pressed", !!(v || previous));
      if (v) {
        r.classList.add("viewport");
        Object.assign(r.style, {
          left: "0px",
          top: "0px",
          width: "100%",
          height: "100%",
        });
      } else {
        r.classList.remove("viewport");
        fit(rect);
      }
    };
  }
  ExodusCore.windowUI = (cfg = {}) => {
    const ctrl = new AbortController(),
      r = el("main", "window", cfg.Parent || document.body),
      signal = ctrl.signal;
    r.style.visibility = "hidden";
    r.style.setProperty("--glass-level", "0");
    const content = el("div", "content", r);
    const w = {
      Name: cfg.Title || "ExodusUi",
      Version: cfg.Version || "v0.1.0",
      Root: r,
      Content: content,
      signal,
      Motion: ExodusCore.motion(r, signal),
      SetTheme: (name, accent) => {
        name = ExodusCore.themeName(name);
        if (!ExodusCore.hasTheme(name)) return false;
        const changed = r.dataset.theme !== name;
        const update = () => {
          r.style.removeProperty("--accent");
          r.style.removeProperty("--onAccent");
          const ok = apply(r, name);
          if (ok)
            w.SetAccent(
              accent || getComputedStyle(r).getPropertyValue("--accent").trim(),
            );
          return ok;
        };
        return changed ? w.Motion.changeTheme(update) : update();
      },
      SetAccent: (v) => {
        if (/^#[0-9a-f]{6}$/i.test(v)) {
          r.style.setProperty("--accent", v);
          const [a, b, c] = v
            .slice(1)
            .match(/../g)
            .map((s) => parseInt(s, 16));
          r.style.setProperty(
            "--onAccent",
            a * 0.299 + b * 0.587 + c * 0.114 > 165 ? "#171717" : "#ffffff",
          );
        }
      },
    };
    document.addEventListener("keydown", (e) => {
      if (!w.Capture || e.isComposing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) w.Capture(e.code);
    }, { signal, capture: true });
    ExodusCore.overlays(w);
    ExodusCore.states(w, cfg.Storage || w.Name);
    const bar = el("header", "titlebar", content),
      logo = icon(bar, cfg.Logo || "ghost", "logo");
    logo.onpointerenter = w.Motion.wobble;
    const meta = el("div", "meta", bar);
    el("strong", "title", meta, w.Name);
    const dot = el("span", "status-dot", meta);
    dot.id = "status-dot";
    dot.role = "status";
    w.SetStatus = (v) => {
      label(dot, v ? "Sincronizado" : "Não conectado");
      dot.classList.toggle("attached", !!v);
    };
    w.SetStatus(false);
    el("span", "version", meta, w.Version);
    if (cfg.Author) el("span", "author", meta, cfg.Author);
    const actions = el("div", "win-controls", bar);
    button(actions, "Minimizar", "minimize", () => w.Minimize(), "win-btn").id =
      "btn-min";
    const max = button(actions, "Maximizar", "maximize", null, "win-btn");
    max.id = "btn-max";
    button(
      actions,
      "Fechar",
      "close",
      () =>
        cfg.Native
          ? w.Close()
          : w.Dialog({
              Title: "Fechar a janela?",
              Text: "A janela será fechada.",
              Danger: true,
              Ok: "Fechar",
              Callback: () => w.Close(),
            }),
      "win-btn close",
    ).id = "btn-close";
    const rail = el("nav", "rail", content),
      nav = el("div", "tabbar", rail);
    nav.role = "tablist";
    w.NavActions = el("div", "navActions", rail);
    const pages = el("div", "pages", content);
    el("div", "footer-line", content);
    const footer = el("footer", "bottombar", content),
      start = el("div", "group-icons", footer),
      end = el("div", "group-icons right", footer);
    w.AddFooterButton = ({ Title, Icon, Right, Callback, Text, Class = "" }) =>
      button(Right ? end : start, Title, Icon, Callback, "foot " + Class, Text);
    ExodusCore.tabs(w, nav, pages);
    const native = !!cfg.Native;
    let task;
    if (native) {
      r.classList.add("viewport");
      Object.assign(r.style, {
        left: "0",
        top: "0",
        width: "100%",
        height: "100%",
      });
      edges(r);
    } else {
      geometry(w, bar, max, cfg);
      task = el("div", "taskbar", document.body);
      task.hidden = true;
      el("b", "", task, w.Name);
      button(task, "Restaurar", null, () => w.Restore(), "btn", "Restaurar");
    }
    let timer,
      mounted = false;
    w.Minimize = () => {
      if (w.Modal || w.closing || w.Minimized) return;
      w.Minimized = true;
      clearTimeout(timer);
      r.inert = true;
      w.Motion.windowReveal(false, () => (task.hidden = false));
    };
    w.Restore = () => {
      if (w.closing || !w.Minimized) return;
      w.Minimized = false;
      task.hidden = true;
      r.style.visibility = "visible";
      r.inert = false;
      w.Motion.windowReveal(true);
      w.Motion.ghost(logo, true);
    };
    w.Show = (minimized = false) => {
      if (mounted) return;
      mounted = true;
      if (minimized && task) {
        w.Minimized = true;
        r.hidden = true;
        task.hidden = false;
        return;
      }
      timer = setTimeout(() => {
        r.style.visibility = "visible";
        w.Motion.windowReveal(true);
        w.Motion.ghost(logo, true);
      }, S.delay * 1000);
    };
    w.Close = (after) => {
      if (w.closing) return;
      w.closing = true;
      r.inert = true;
      if (task) task.inert = true;
      clearTimeout(timer);
      w.Motion.windowReveal(false, () => {
        ctrl.abort();
        w.Release(r);
        r.remove();
        task?.remove();
        after?.();
      });
    };
    w.Destroy = () => w.Close();
    w.Restart = () => w.Close(() => location.reload());
    return w;
  };
})(ExodusCore);
