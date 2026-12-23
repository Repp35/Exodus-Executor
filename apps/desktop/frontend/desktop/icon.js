// A window icon is a native resource, not another permanent copy of the logo.
window.ExodusWindowIcon = (w, native) => {
  const ImageResource = window.__TAURI__?.image?.Image;
  const logo = w.Root.querySelector("img.logo");
  if (!logo || !ImageResource?.new || !native.setIcon) return Promise.resolve();

  const size = 128;
  const cache = new Map();
  let requested = "", queue = Promise.resolve();

  async function pixels(src, neutral) {
    const key = src + "|" + neutral;
    if (cache.has(key)) return cache.get(key);

    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const factor = size / Math.max(image.naturalWidth, image.naturalHeight);
    const width = image.naturalWidth * factor;
    const height = image.naturalHeight * factor;
    ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
    const rgba = ctx.getImageData(0, 0, size, size).data;
    if (neutral) {
      for (let i = 0; i < rgba.length; i += 4) {
        // Rec. 709 luminance, preserving alpha and the original artwork.
        const gray = Math.round(rgba[i] * 0.2126 + rgba[i + 1] * 0.7152 + rgba[i + 2] * 0.0722);
        rgba[i] = rgba[i + 1] = rgba[i + 2] = gray;
      }
    }
    const result = Array.from(rgba);
    cache.set(key, result);
    return result;
  }

  function sync() {
    const src = logo.src;
    const neutral = ["Escuro", "Claro"].includes(w.Root.dataset.theme);
    const key = src + "|" + neutral;
    if (key === requested || w.signal.aborted) return queue;
    requested = key;
    queue = queue.then(async () => {
      if (key !== requested || w.signal.aborted) return;
      const rgba = await pixels(src, neutral);
      if (key !== requested || w.signal.aborted) return;
      const image = await ImageResource.new(rgba, size, size);
      try {
        if (key === requested && !w.signal.aborted)
          await native.setIcon(image);
      } finally {
        await image.close();
      }
    }).catch(error => {
      if (!w.signal.aborted) console.warn("[Exodus] Ícone nativo:", error);
      // A failed load does not prevent a later theme or fallback from applying.
      if (requested === key) requested = "";
    });
    return queue;
  }

  const observer = new MutationObserver(sync);
  observer.observe(w.Root, { attributes: true, attributeFilter: ["data-theme"] });
  observer.observe(logo, { attributes: true, attributeFilter: ["src"] });
  logo.addEventListener("load", sync, { signal: w.signal });
  w.signal.addEventListener("abort", () => observer.disconnect(), { once: true });
  return sync();
};
