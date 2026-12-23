(({ el, button, call }) => {
  ExodusCore.overlays = (w) => {
    const { Root: r, Motion: m, signal } = w;
    let toast, timer, progressAnimation, pop;
    w.Notify = (
      title,
      text = "",
      kind = "info",
      duration = (w.Options?.toastDuration?.Value ?? 5) * 1000,
    ) => {
      clearTimeout(timer);
      progressAnimation?.cancel();
      progressAnimation = null;
      if (toast) { gsap.killTweensOf(toast); toast.remove(); }
      toast = el("div", "toast " + kind, r);
      toast.role = "status";
      el("b", "", toast, title);
      el("div", "", toast, text);
      const progress = el("i", "timeLeft", toast);
      if (!r.classList.contains("still"))
        progressAnimation = progress.animate(
          [{ width: "calc(100% - 24px)" }, { width: "0px" }],
          { duration, easing: "linear", fill: "forwards" },
        );
      m.reveal(toast);
      const n = toast;
      timer = setTimeout(() => m.reveal(n, false, () => {
        n.remove();
        if (toast === n) {
          progressAnimation?.cancel();
          progressAnimation = null;
          toast = null;
        }
      }), duration);
    };
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      progressAnimation?.cancel();
      toast?.remove();
    }, { once: true });
    w.Dialog = ({
      Title,
      Text,
      Ok = "Confirmar",
      Cancel = "Cancelar",
      Danger = false,
      Build,
      Callback,
      Validate,
      Alternate,
    }) => {
      if (w.Modal || w.closing) return;
      w.CloseMenu();
      const prev = document.activeElement;
      const layer = el("div", "backdrop", r),
        d = el("form", "dialog", layer);
      w.Modal = d;
      r.classList.add("modalOpen");
      d.role = "dialog";
      d.setAttribute("aria-modal", "true");
      d.setAttribute("aria-label", Title);
      el("h2", "", d, Title);
      if (Text) el("p", "", d, Text);
      let closing = false, validating = false;
      async function close(confirm = false, alternate = false) {
        if (closing || validating) return;
        if (confirm && Validate) {
          validating = true;
          const submit = d.querySelector('button[type="submit"]');
          if (submit) submit.disabled = true;
          let valid = false;
          try { valid = await Validate(d); }
          catch (err) { console.warn("[Exodus] Dialog:", err); }
          finally {
            validating = false;
            if (submit) submit.disabled = false;
          }
          if (!valid) return;
        }
        closing = true;
        r.classList.remove("modalOpen");
        d.inert = true;
        m.to(layer, { opacity: 0 }, 0.26, false);
        m.to(d, { opacity: 0, scale: 0.965, y: 10, ease: "back.in(1.12)" }, 0.34, false, () => {
          layer.remove();
          w.Modal = null;
          w.Content.inert = false;
          prev?.focus({ preventScroll: true });
          if (alternate) call(Alternate.Callback, d);
          else if (confirm) call(Callback, d);
        });
      }
      call(Build, d, close);
      const a = el("div", "actions", d);
      if (Cancel) button(a, Cancel, null, () => close(), "btn", Cancel);
      if (Alternate) button(a, Alternate.Text, null, () => close(false, true), "btn", Alternate.Text);
      if (Ok)
        button(
          a,
          Ok,
          null,
          null,
          Danger ? "btn danger" : "btn primary",
          Ok,
        ).type = "submit";
      d.onsubmit = (e) => {
        e.preventDefault();
        close(true);
      };
      layer.onpointerdown = (e) => {
        if (e.target === layer) close();
      };
      d.onkeydown = (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        }
        if (e.key === "Tab") {
          let list = [
            ...d.querySelectorAll(
              "input:not([hidden]),textarea,button:not([hidden]):not(:disabled),select",
            ),
          ].filter(n => n.getClientRects().length && !n.closest("[inert]") && n.tabIndex >= 0);
          if (!list.length) return;
          if (e.shiftKey && document.activeElement === list[0]) {
            list.at(-1).focus();
            e.preventDefault();
          } else if (!e.shiftKey && document.activeElement === list.at(-1)) {
            list[0].focus();
            e.preventDefault();
          }
        }
      };
      w.Content.inert = true;
      gsap.set(d, { opacity: 0, scale: 0.965, y: 10 });
      m.to(d, { opacity: 1, scale: 1, y: 0, ease: "back.out(1.12)" }, 0.34);
      layer.style.opacity = 0;
      m.to(layer, { opacity: 1 }, 0.26);
      const focus =
        d.querySelector("input:not([type=range]):not([type=file]),textarea") ||
        d.querySelector("button");
      focus?.focus();
      if (focus?.type === "text") focus.select();
      return d;
    };
    w.CloseMenu = () => {
      if (!pop) return;
      const { node, anchor } = pop;
      pop = null;
      anchor.setAttribute("aria-expanded", "false");
      node.inert = true;
      m.reveal(node, false, () => node.remove());
    };
    w.Menu = (anchor, entries) => {
      const same = pop?.anchor === anchor;
      w.CloseMenu();
      if (same) return;
      const node = el("div", "menu", r);
      pop = { node, anchor };
      anchor.setAttribute("aria-expanded", "true");
      for (const [title, fn, ico, active] of entries)
        button(
          node,
          title,
          ico,
          () => {
            w.CloseMenu();
            call(fn);
          },
          "menuItem " + (active ? "selected" : ""),
          title,
        );
      const b = anchor.getBoundingClientRect(),
        p = r.getBoundingClientRect();
      const zoom = +getComputedStyle(r).getPropertyValue("--ui-scale") || 1;
      node.style.zoom = zoom;
      const menu = node.getBoundingClientRect();
      node.style.left =
        Math.max(
          6,
          Math.min(b.right - p.left - menu.width, p.width - menu.width - 6),
        ) /
          zoom +
        "px";
      node.style.top =
        Math.max(
          6,
          b.bottom - p.top + menu.height + 8 < p.height
            ? b.bottom - p.top + 4
            : b.top - p.top - menu.height - 4,
        ) /
          zoom +
        "px";
      m.reveal(node);
      node.querySelector("button")?.focus({ preventScroll: true });
    };
    document.addEventListener(
      "pointerdown",
      (e) => {
        if (
          pop &&
          !pop.node.contains(e.target) &&
          !pop.anchor.contains(e.target)
        )
          w.CloseMenu();
      },
      { signal, capture: true },
    );
    r.addEventListener(
      "scroll",
      (e) => {
        if (pop && !pop.node.contains(e.target)) w.CloseMenu();
      },
      { signal, capture: true },
    );
    r.addEventListener(
      "keydown",
      (e) => {
        if (pop && e.key === "Escape") {
          pop.anchor.focus();
          w.CloseMenu();
          e.stopPropagation();
        }
      },
      { signal },
    );
  };
})(ExodusCore);
