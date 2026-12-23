"use strict";
window.ExodusCore = (() => {
  const spec = Object.freeze({
    width: 840,
    height: 520,
    minW: 320,
    minH: 280,
    margin: 24,
    navLimit: 8,
    drag: 6,
    childOutline: true,
    delay: 0.7,
    surface: 0.32,
    pageOut: 0.16,
    pageIn: 0.32,
    pageOverlap: 0.06,
    theme: 0.82,
    windowIn: 0.58,
    windowOut: 0.58,
    feedback: 0.24,
    control: 0.26,
    press: 0.97,
    slide: 8,
    sizes: {
      gap: 6,
      block: 12,
      inset: 12,
      pad: 14,
      cardH: 44,
      controlH: 28,
      headerH: 50,
      footerH: 44,
      navH: 36,
      grip: 16,
      icon: 18,
    },
  });
  const el = (tag, cls = "", parent, text) => {
    const n = document.createElement(tag);
    n.className = cls;
    if (text != null) n.textContent = text;
    parent?.append(n);
    return n;
  };
  const warn = (...a) => {
    console.warn("[Exodus]", ...a);
    return null;
  };
  const call = (fn, ...a) => {
    try {
      return fn?.(...a);
    } catch (e) {
      warn(e);
    }
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const label = (node, title) => {
    node.setAttribute("aria-label", title);
    node.title = title;
    return node;
  };
  const storage = {
    get(k, d) {
      try {
        const s = localStorage.getItem(k);
        return s === null ? d : JSON.parse(s);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
        return true;
      } catch {
        return false;
      }
    },
  };
  return { spec, el, warn, call, clamp, label, storage };
})();
