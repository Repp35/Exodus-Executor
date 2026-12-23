(() => {
  const FALLBACK = () => window.ExodusUIManifest;
  async function loadManifest() {
    if (window.__EXODUS_UI_MANIFEST) return window.__EXODUS_UI_MANIFEST;
    try {
      const invoke = window.__TAURI__?.core?.invoke;
      if (invoke) return await invoke("get_ui_manifest");
    } catch {}
    try {
      if (location.protocol === "file:") return FALLBACK();
      const res = await fetch("ui/settings/preferences.json");
      if (res.ok) return await res.json();
    } catch {}
    return FALLBACK();
  }

  const leaves = (components = []) => components.flatMap(c =>
    c.components ? leaves(c.components) : [c]);
  const manifestLeaves = manifest => (manifest.sections || []).flatMap(s => leaves(s.components));
  Object.assign(ExodusCore, { loadUIManifest: loadManifest, manifestLeaves });
})();
