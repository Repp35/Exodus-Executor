// No aplicativo nativo, o workspace pertence à pasta editável do usuário.
// Um registro antigo no IndexedDB é migrado somente após gravação bem-sucedida.
const browserWorkspaceStorage = async (key) => {

  const legacy = ExodusCore.storage;
  let db;
  try {
    db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("exodus.workspace", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("snapshots");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Workspace ocupado"));
    });
  } catch (error) {
    console.warn("[Exodus] IndexedDB:", error);
    return {
      mode: "local",
      value: legacy.get(key, null),
      write: async (value) => legacy.set(key, value),
      close() {},
    };
  }
  const recordKey = (type, id) => key + ":" + type + ":" + id;
  let loadedIndex;
  function read() {
    return new Promise((resolve, reject) => {
      const tx = db.transaction("snapshots", "readonly");
      const records = tx.objectStore("snapshots");
      const request = records.get(key);
      let value;
      request.onsuccess = () => {
        const header = request.result;
        if (!header || header.version !== 2) { value = header; return; }
        if (!Array.isArray(header.tabs) || !Array.isArray(header.saved)) {
          tx.abort();
          return;
        }
        loadedIndex = header;
        value = { active: header.active, tabs: [], saved: [] };
        for (const type of ["tabs", "saved"]) {
          for (const id of header[type]) {
            const item = records.get(recordKey(type, id));
            item.onsuccess = () => { if (item.result) value[type].push(item.result); };
          }
        }
      };
      tx.oncomplete = () => resolve(value);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  let stored;
  try { stored = await read(); }
  catch (error) {
    db.close();
    console.warn("[Exodus] Leitura do workspace:", error);
    // Do not overwrite a database we failed to read.
    return {
      mode: "unavailable",
      value: legacy.get(key, null),
      write: async () => false,
      close() {},
    };
  }
  const value = stored ?? legacy.get(key, null);
  let previous = new Map();
  let header;
  if (loadedIndex) {
    for (const type of ["tabs", "saved"])
      for (const item of stored[type]) previous.set(recordKey(type, item.id), { ...item });
    header = JSON.stringify(loadedIndex);
  }
  const equal = (a, b) => a && b &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(k => Object.is(a[k], b[k]));
  return {
    mode: "indexeddb",
    value,
    write(value) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction("snapshots", "readwrite");
        const records = tx.objectStore("snapshots");
        const next = new Map();
        const index = { version: 2, active: value.active, tabs: [], saved: [] };
        for (const type of ["tabs", "saved"]) {
          for (const item of value[type]) {
            const id = recordKey(type, item.id);
            const copy = { ...item };
            next.set(id, copy);
            index[type].push(item.id);
            if (!equal(previous.get(id), copy)) records.put(copy, id);
          }
        }
        for (const id of previous.keys()) if (!next.has(id)) records.delete(id);
        const serialized = JSON.stringify(index);
        if (serialized !== header) records.put(index, key);
        tx.oncomplete = () => {
          previous = next;
          header = serialized;
          try { localStorage.removeItem(key); } catch {}
          resolve(true);
        };
        tx.onerror = tx.onabort = () => reject(tx.error);
      });
    },
    close() { db.close(); },
  };
};

ExodusExecutor.workspaceStorage = async (key) => {
  const invoke = window.__TAURI__?.core?.invoke;
  if (!invoke) return browserWorkspaceStorage(key);
  // Falhas de leitura devem impedir gravações, para não substituir dados existentes.
  let native;
  try { native = await invoke("read_workspace"); }
  catch (error) {
    console.warn("[Exodus] Workspace nativo indisponível:", error);
    return { mode: "unavailable", value: null, write: async () => false, close() {} };
  }
  let legacy;
  if (native == null) legacy = await browserWorkspaceStorage(key);
  return {
    mode: "file",
    value: native ?? legacy.value,
    async write(value) {
      await invoke("write_workspace", { state: value });
      legacy?.close();
      legacy = null;
      return true;
    },
    close() { legacy?.close(); },
  };
};
