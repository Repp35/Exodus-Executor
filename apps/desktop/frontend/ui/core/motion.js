(({ spec: S }) => {
  ExodusCore.motion = (root, signal) => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let enabled = !reduced,
      speed = 1,
      logo,
      lastPointer,
      themeTween,
      themeClock,
      themeTimer,
      oldTheme,
      windowTween,
      windowRevision = 0,
      pageTween,
      pageTarget,
      pageNodes = [];

    const jobs = new Set();
    function to(n, props, d = S.surface, enter = true, finish) {
      if (!enabled || !d || document.hidden) {
        gsap.set(n, props);
        finish?.();
        return;
      }
      let t = gsap.to(n, {
        ...props,
        duration: d / speed,
        ease: props.ease ?? (enter ? "sine.out" : "quart.out"),
        overwrite: "auto",
        onInterrupt: () => jobs.delete(t),
        onComplete: () => {
          jobs.delete(t);
          finish?.();
        },
      });
      jobs.add(t);
      return t;
    }
    function reveal(n, show = true, done, scale = 0.92) {
      gsap.killTweensOf(n, "scaleX,scaleY,opacity");
      if (show && n.hidden) {
        n.hidden = false;
        gsap.set(n, { opacity: 0, scale });
      } else if (show && !n.style.opacity) {
        gsap.set(n, { opacity: 0, scale });
      }
      to(
        n,
        { scale: show ? 1 : scale, opacity: show ? 1 : 0 },
        S.surface,
        show,
        () => {
          n.hidden = !show;
          done?.();
        },
      );
    }
    function pageState(n, visible) {
      n.hidden = !visible;
      n.inert = !visible;
      n.setAttribute("aria-hidden", String(!visible));
      n.classList.remove("page-leaving");
      gsap.set(n, { clearProps: "transform,opacity" });
    }
    function finishPage() {
      pageTween?.kill();
      pageTween = null;
      for (const n of pageNodes) pageState(n, n === pageTarget);
      pageNodes = [];
    }
    function switchPage(next, previous, nodes) {
      pageTween?.kill();
      pageTween = null;
      pageTarget = next;
      pageNodes = nodes;
      const wasVisible = !next.hidden;
      const leave = previous && previous !== next && !previous.hidden;
      for (const n of nodes)
        if (n !== next && n !== previous) pageState(n, false);
      if (
        !enabled ||
        !leave ||
        root.hidden ||
        getComputedStyle(root).visibility !== "visible"
      ) {
        finishPage();
        return;
      }
      previous.inert = true;
      previous.setAttribute("aria-hidden", "true");
      previous.classList.add("page-leaving");
      next.hidden = false;
      next.inert = false;
      next.setAttribute("aria-hidden", "false");
      next.classList.remove("page-leaving");
      const direction = nodes.indexOf(next) >= nodes.indexOf(previous) ? 1 : -1;
      if (!wasVisible) gsap.set(next, { opacity: 0, x: direction * S.slide, y: 3 });
      pageTween = gsap
        .timeline({
          onComplete: () => {
            pageTween = null;
            finishPage();
          },
        })
        .to(
          previous,
          { opacity: 0, x: -direction * S.slide / 2, duration: S.pageOut, ease: "sine.inOut" },
          0,
        )
        .to(
          next,
          { opacity: 1, x: 0, y: 0, duration: S.pageIn, ease: "power2.out" },
          S.pageOut - S.pageOverlap,
        )
        .timeScale(speed);
    }
    function finishTheme() {
      clearInterval(themeTimer);
      if (themeClock) gsap.ticker.remove(themeClock);
      themeClock = null;
      themeTween?.kill();
      themeTween = null;
      oldTheme?.remove();
      oldTheme = null;
      root.classList.remove("theme-in");
      for (const key of [
        "--themeX",
        "--themeY",
        "--themeRadius",
        "--themeImageAlpha",
      ])
        root.style.removeProperty(key);
    }
    function changeTheme(update) {
      finishPage();
      finishTheme();
      const bounds = root.getBoundingClientRect();
      if (
        !enabled ||
        !root.dataset.theme ||
        root.hidden ||
        !bounds.width ||
        getComputedStyle(root).visibility !== "visible" ||
        windowTween ||
        !(
          CSS.supports("mask-image", "radial-gradient(black, transparent)") ||
          CSS.supports(
            "-webkit-mask-image",
            "radial-gradient(black, transparent)",
          )
        )
      )
        return update();
      const old = root.cloneNode(true);
      oldTheme = old;
      old.classList.add("theme-out", "theme-snapshot");
      old.inert = true;
      old.setAttribute("aria-hidden", "true");
      root.after(old);
      const originals = root.querySelectorAll("*"),
        copies = old.querySelectorAll("*");
      // Preserve scroll positions and form state without remounting the live UI.
      for (let i = 0; i < originals.length; i++) {
        const a = originals[i],
          b = copies[i];
        if (a.scrollTop || a.scrollLeft) {
          b.scrollTop = a.scrollTop;
          b.scrollLeft = a.scrollLeft;
        }
        if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement) {
          if (a.type !== "file") b.value = a.value;
          if (a.type === "checkbox" || a.type === "radio")
            b.checked = a.checked;
        }
        if (a instanceof HTMLSelectElement) b.selectedIndex = a.selectedIndex;
      }
      for (const n of old.querySelectorAll(".menu,.glassBubble")) n.remove();
      const p =
        lastPointer && performance.now() - lastPointer.time < 5000
          ? lastPointer
          : null;
      const x = Math.max(
        0,
        Math.min(
          root.offsetWidth,
          p
            ? ((p.x - bounds.left) * root.offsetWidth) / bounds.width
            : root.offsetWidth / 2,
        ),
      );
      const y = Math.max(
        0,
        Math.min(
          root.offsetHeight,
          p
            ? ((p.y - bounds.top) * root.offsetHeight) / bounds.height
            : root.offsetHeight / 2,
        ),
      );
      const end =
        Math.hypot(
          Math.max(x, root.offsetWidth - x),
          Math.max(y, root.offsetHeight - y),
        ) + 30;
      const oldLogoSrc = old
        .querySelector(".logo img,.logo")
        ?.getAttribute("src");
      const result = update();
      const newLogoSrc = root
        .querySelector(".logo img,.logo")
        ?.getAttribute("src");
      const imagesChange =
        oldLogoSrc !== newLogoSrc ||
        old.dataset.theme === "Kawaii" ||
        root.dataset.theme === "Kawaii";
      const point = { radius: 0, progress: 0 };
      for (const n of [old, root]) {
        n.style.setProperty("--themeX", x + "px");
        n.style.setProperty("--themeY", y + "px");
      }
      root.classList.add("theme-in");
      function paint() {
        const radius = point.radius + "px";
        old.style.setProperty("--themeRadius", radius);
        root.style.setProperty("--themeRadius", radius);
        if (imagesChange) {
          old.style.setProperty("--themeImageAlpha", 1 - point.progress * 0.8);
          root.style.setProperty(
            "--themeImageAlpha",
            0.12 + point.progress * 0.88,
          );
        }
      }
      paint();
      themeTween = gsap.to(point, {
        paused: true,
        radius: end,
        progress: 1,
        duration: S.theme / speed,
        ease: "power2.inOut",
        onUpdate: paint,
        onComplete: finishTheme,
      });
      // Some WebKit renderers throttle animation frames while compositing masks.
      // Drive the same GSAP easing from wall time, with a timer only when frames stall.
      const started = performance.now();
      let lastTick = started;
      themeClock = () => {
        lastTick = performance.now();
        themeTween?.progress(
          Math.min(1, (lastTick - started) / ((S.theme * 1000) / speed)),
        );
      };
      themeTimer = setInterval(() => {
        if (performance.now() - lastTick > 40) themeClock?.();
      }, 30);
      gsap.ticker.add(themeClock);
      return result;
    }
    let glassVisible = false;
    function announceGlass(visible) {
      if (glassVisible === visible) return;
      glassVisible = visible;
      root.dispatchEvent(new CustomEvent("exodus:glass", { detail: visible }));
    }
    function windowReveal(show, done) {
      finishPage();
      finishTheme();
      const revision = ++windowRevision;
      windowTween?.kill();
      windowTween = null;
      const parts = [
        ...root.querySelectorAll(
          ":scope > .content > .titlebar,:scope > .content > .rail,:scope > .content > .pages,:scope > .content > .bottombar",
        ),
      ];
      const clean = () => {
        if (revision !== windowRevision || signal.aborted) return;
        root.hidden = !show;
        gsap.set(root, { clearProps: "transform,opacity" });
        gsap.set(parts, { clearProps: "transform,opacity" });
        if (show) root.style.removeProperty("--glass-level");
        else root.style.setProperty("--glass-level", "0");
        windowTween = null;
        announceGlass(show);
        done?.();
      };
      if (
        !enabled ||
        (!show &&
          (root.hidden || getComputedStyle(root).visibility === "hidden"))
      ) {
        clean();
        return;
      }
      root.hidden = false;
      if (show) {
        gsap.set(root, {
          opacity: 0,
          scale: 0.925,
          y: 17,
          "--glass-level": 0,
        });
        gsap.set(parts, { opacity: 0, y: 7 });
        windowTween = gsap
          .timeline({ onComplete: clean })
          .to(root, { opacity: 1, duration: 0.32, ease: "sine.out" }, 0)
          .to(
            root,
            { scale: 1, y: 0, duration: S.windowIn, ease: "back.out(1.18)" },
            0,
          )
          .to(
            parts,
            {
              opacity: 1,
              y: 0,
              duration: 0.31,
              ease: "sine.out",
              stagger: 0.035,
            },
            0,
          )
          .to(
            root,
            { "--glass-level": 1, duration: 0.35, ease: "sine.inOut" },
            0.085,
          )
          .call(() => announceGlass(true), [], 0.14)
          .timeScale(speed);
      } else {
        // Keep the live window and its contents mounted for the complete
        // reverse reveal. One opacity tween avoids multiplying two fades.
        const completed = () => {
          windowTween = null;
          // Wait for the final zero-opacity frame to be presented before
          // hiding/removing the DOM (or destroying the native window).
          let presented = false;
          const finish = () => {
            if (presented) return;
            presented = true;
            clean();
          };
          requestAnimationFrame(() => requestAnimationFrame(finish));
          setTimeout(finish, 100);
        };
        windowTween = gsap
          .timeline({ onComplete: completed })
          .to(
            root,
            {
              scale: 0.925,
              y: 17,
              duration: S.windowOut,
              ease: "sine.inOut",
            },
            0,
          )
          .to(
            parts,
            {
              y: 7,
              duration: S.windowOut - 0.07,
              stagger: { each: 0.018, from: "end" },
              ease: "sine.inOut",
            },
            0,
          )
          .to(
            root,
            {
              opacity: 0,
              duration: S.windowOut - 0.1,
              ease: "sine.in",
            },
            0.1,
          )
          .to(
            root,
            {
              "--glass-level": 0,
              duration: S.windowOut - 0.1,
              ease: "sine.inOut",
            },
            0.1,
          )
          .call(() => announceGlass(false), [], S.windowOut - 0.05)
          .timeScale(speed);
      }
    }
    root.addEventListener(
      "pointerdown",
      (e) => {
        if (e.isPrimary && e.button === 0)
          lastPointer = { x: e.clientX, y: e.clientY, time: performance.now() };
      },
      { capture: true, signal },
    );
    // A resize or drag must never leave a stale visual layer at the old geometry.
    window.addEventListener("resize", finishTheme, { signal });
    // The logo is animated on entry and hover, not on an endless ticker.
    function ghost(n, enter = false) {
      logo = n;
      gsap.killTweensOf(n);
      gsap.set(n, { y: 0, scaleY: 1, rotation: 0 });
      if (enabled && enter)
        to(n, { y: 0, ease: "back.out(1.7)", startAt: { y: -14 } }, 0.48);
    }
    function enterItems(nodes) {
      if (!enabled || root.hidden || document.hidden ||
          getComputedStyle(root).visibility !== "visible") return;
      const items = [...nodes].slice(0, 10);
      for (const [index, n] of items.entries()) {
        gsap.set(n, { opacity: 0, y: 5 });
        to(n, { opacity: 1, y: 0, delay: index * 0.018 / speed }, 0.22, true,
          () => gsap.set(n, { clearProps: "transform,opacity" }));
      }
    }
    function fold(n, arrow, open, immediate = false) {
      gsap.killTweensOf(n);
      gsap.killTweensOf(arrow);
      if (n.hidden) gsap.set(n, { height: 0, opacity: 0, scale: 0.96 });
      n.hidden = false;
      n.style.overflow = "hidden";
      const end = () => {
        n.style.height = "auto";
        n.hidden = !open;
        n.style.overflow = "";
      };
      const props = {
        height: open ? n.scrollHeight : 0,
        opacity: open ? 1 : 0,
        scale: open ? 1 : 0.96,
      };
      if (immediate) {
        gsap.set(n, props);
        gsap.set(arrow, { rotation: open ? 180 : 0 });
        end();
        return;
      }
      to(arrow, { rotation: open ? 180 : 0 }, S.surface, open);
      to(n, props, S.surface, open, end);
    }
    root.addEventListener(
      "pointerdown",
      (event) => {
        const target = event.target.closest(".tab,.btn.primary,.foot.execute");
        if (!enabled || !target || target.disabled || event.button !== 0)
          return;
        const bounds = target.getBoundingClientRect();
        const bubble = document.createElement("i");
        bubble.className = "glassBubble";
        bubble.style.left = event.clientX - bounds.left + "px";
        bubble.style.top = event.clientY - bounds.top + "px";
        target.append(bubble);
        gsap.set(bubble, { scale: 0.15, opacity: 0.6 });
        to(
          bubble,
          {
            scale: Math.min(6, bounds.width / 22 + 1),
            opacity: 0,
            ease: "power2.out",
          },
          0.4,
          true,
          () => bubble.remove(),
        );
      },
      { signal },
    );
    let pressed;
    function release() {
      if (!pressed) return;
      const n = pressed;
      pressed = null;
      to(n, { scale: 1, ease: "back.out(1.8)" }, S.feedback, true,
        () => gsap.set(n, { clearProps: "transform" }));
    }
    root.addEventListener("pointerdown", e => {
      const n = e.target.closest("button,[data-press]");
      if (!enabled || !n || n.disabled || e.button !== 0) return;
      release();
      pressed = n;
      to(n, { scale: S.press }, S.feedback);
    }, { signal });
    for (const type of ["pointerup", "pointercancel", "blur"])
      window.addEventListener(type, release, { signal });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) return;
      release();
      finishPage();
      finishTheme();
      for (const t of [...jobs]) t.progress(1);
    }, { signal });
    signal.addEventListener("abort", () => {
      finishPage();
      finishTheme();
      windowRevision++;
      windowTween?.kill();
      for (const t of jobs) t.kill();
      jobs.clear();
    });
    return {
      to,
      ghost,
      enterItems,
      fold,
      reveal,
      changeTheme,
      finishTheme,
      windowReveal,
      switchPage,
      setSpeed(v) {
        speed = Math.max(0.5, Math.min(2, v));
        root.style.setProperty("--motion-rate", speed);
        if (pageTween) pageTween.timeScale(speed);
        if (windowTween) windowTween.timeScale(speed);
      },
      enable(v) {
        enabled = v && !reduced;
        root.classList.toggle("still", !enabled);
        if (!enabled) {
          finishPage();
          finishTheme();
          windowTween?.progress(1);
          for (const t of [...jobs]) t.progress(1);
        }
        if (logo) ghost(logo);
      },
      page(n) {
        gsap.killTweensOf(n);
        const animate = enabled && !document.hidden && !root.hidden &&
          getComputedStyle(root).visibility === "visible" && !!n.getClientRects().length;
        gsap.set(n, { y: animate ? S.slide : 0, opacity: animate ? 0 : 1 });
        to(n, { y: 0, opacity: 1, ease: "power2.out" }, animate ? S.pageIn : 0, true, () =>
          gsap.set(n, { clearProps: "transform,opacity" }),
        );
      },
      wobble() {
        if (logo && enabled) {
          gsap.set(logo, { rotation: -7 });
          to(logo, { rotation: 0, ease: "elastic.out(1,.4)" }, 0.75);
        }
      },
      pulse(n) {
        gsap.set(n, { opacity: 0.75 });
        to(n, { opacity: 1 }, S.control);
      },
    };
  };
})(ExodusCore);
