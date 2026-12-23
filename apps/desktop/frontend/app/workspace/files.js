(({ el }) => {
  ExodusExecutor.files = async (w, refresh) => {
    const key = "exodus.workspace.v1",
      templates = ExodusExecutor.catalog;
    const blank = (name, text = "", extra = {}) => ({
      id: crypto.randomUUID(),
      name,
      text,
      ...extra,
    });
    const fromModel = (t) =>
      blank(t.name, t.text, {
        source: t.id,
        image: t.image,
        imported: !!t.origin,
      });
    const store = await ExodusExecutor.workspaceStorage(key);
    const stored = store.value;
    const usable = (t) =>
      t &&
      typeof t.name === "string" &&
      typeof t.id === "string" &&
      typeof t.text === "string";
    // Recover valid records individually instead of dropping the entire library
    // when a single old record is invalid.
    const unique = (items) => {
      const ids = new Set();
      return (Array.isArray(items) ? items : []).filter(t => {
        if (!usable(t) || ids.has(t.id)) return false;
        ids.add(t.id);
        return true;
      });
    };
    const db = { saved: unique(stored?.saved), tabs: unique(stored?.tabs), active: stored?.active };
    const savedIds = new Set(db.saved.map(t => t.id));
    for (const t of db.tabs) if (t.saved && !savedIds.has(t.saved)) {
      delete t.saved;
      t.imported = true;
    }
    if (!db.tabs.length) db.tabs.push(fromModel(templates[0]));
    if (w.ExecutorPreferences?.restoreTabs === false) {
      // A preference to start clean must not silently delete unsaved code.
      const savedById = new Map(db.saved.map(item => [item.id, item]));
      db.tabs = db.tabs.filter(t => {
        const saved = savedById.get(t.saved);
        return saved ? saved.text !== t.text || saved.name !== t.name
          : t.imported || t.text !== (templates.find(x => x.id === t.source)?.text || "");
      });
      if (!db.tabs.length) db.tabs.push(fromModel(templates[0]));
    }
    db.active = db.tabs.find((t) => t.id === db.active)?.id || db.tabs[0]?.id;
    for (const item of [...db.tabs, ...db.saved]) {
      if (/^(?:executor\/)?assets\/photos\/[1-6]\.jpg$/.test(item.image || ""))
        item.image = "app/" + item.image.replace(/^executor\//, "");
    }
    const snapshots = new Map();
    const snapshotLimit = 24;
    let editor, timer, maxTimer, pending, failed = false;
    let revision = 1, written = 0;
    const active = () => db.tabs.find((t) => t.id === db.active);
    function flush() {
      clearTimeout(timer);
      clearTimeout(maxTimer);
      timer = maxTimer = undefined;
      if (pending) return pending;
      if (revision === written) return Promise.resolve(true);
      pending = (async () => {
        try {
          while (written !== revision) {
            const target = revision;
            if (!await store.write(db)) throw new Error("Armazenamento indisponível");
            written = target;
          }
          failed = false;
          return true;
        } catch (err) {
          if (!failed) w.Notify("Não foi possível gravar", "Seus textos continuam abertos. Exporte-os e tente novamente.", "error");
          failed = true;
          console.warn("[Exodus] Workspace:", err);
          return false;
        }
      })().finally(() => { pending = undefined; });
      return pending;
    }
    function persist() {
      revision++;
      return flush();
    }
    function schedule() {
      revision++;
      clearTimeout(timer);
      timer = setTimeout(flush, 650);
      maxTimer ??= setTimeout(flush, 3000);
    }
    function remember(id) {
      snapshots.delete(id);
      snapshots.set(id, editor.snapshot());
      if (snapshots.size > snapshotLimit) snapshots.delete(snapshots.keys().next().value);
    }
    function dirty(t) {
      const saved = db.saved.find((x) => x.id === t.saved);
      return saved
        ? saved.text !== t.text || saved.name !== t.name
        : t.text !== (templates.find((x) => x.id === t.source)?.text || "") ||
            !!t.imported;
    }
    function select(t, focus = true) {
      if (!t) return;
      const current = active(), changed = t !== current;
      if (editor && current && changed) remember(current.id);
      if (!db.tabs.includes(t)) db.tabs.push(t);
      db.active = t.id;
      if (changed) {
        editor.open(t.text, snapshots.get(t.id));
        snapshots.delete(t.id);
      }
      w.SelectTab("executor");
      if (changed) { schedule(); refresh(); }
      if (focus) editor.focus();
    }
    function newTab() {
      const names = new Set([...db.tabs, ...db.saved].map(t => t.name.toLowerCase()));
      let i = 1;
      while (names.has("script " + i + ".luau")) i++;
      select(blank("Script " + i + ".luau"));
    }
    function open(item) {
      const current = db.tabs.find((t) =>
        item.model ? t.source === item.id : t.saved === item.id,
      );
      select(
        current ||
          (item.model
            ? fromModel(item)
            : blank(item.name, item.text, {
                saved: item.id,
                image: item.image,
              })),
      );
    }
    async function copy(t) {
      try {
        await navigator.clipboard.writeText(t.text);
        w.Notify("Copiado", t.name, "success");
      } catch {
        const area = el("textarea", "", document.body);
        area.value = t.text;
        area.select();
        const done = document.execCommand("copy");
        area.remove();
        w.Notify(
          done ? "Copiado" : "Área de transferência indisponível",
          t.name,
          done ? "success" : "warn",
        );
      }
    }
    const create = ExodusExecutor.scriptForm({
      w, db, blank, persist, refresh, snapshots, active, getEditor: () => editor, exportText,
    });
    function drop(t) {
      const idx = db.tabs.indexOf(t);
      if (idx < 0) return;
      const was = t === active();
      db.tabs.splice(idx, 1);
      snapshots.delete(t.id);
      if (!db.tabs.length) db.tabs.push(blank("Script 1.luau"));
      if (was) {
        db.active = null;
        select(db.tabs[Math.min(idx, db.tabs.length - 1)]);
      } else {
        schedule();
        refresh();
      }
      flush();
    }
    function close(t) {
      if (!db.tabs.includes(t)) return;
      if (dirty(t))
        w.Dialog({
          Title: "Fechar script com alterações?",
          Text: t.name,
          Ok: "Descartar",
          Danger: true,
          Alternate: { Text: "Salvar e fechar", Callback: () => save(t, () => drop(t)) },
          Callback: () => drop(t),
        });
      else drop(t);
    }
    function askName(title, t, cb) {
      let field, name;
      w.Dialog({
        Title: title,
        Ok: "Confirmar",
        Build: (d) => {
          field = el("input", "field", d);
          field.value = t.name;
          field.required = true;
          field.maxLength = 100;
          field.setAttribute("aria-label", "Nome do script");
          field.oninput = () => field.setCustomValidity("");
        },
        Validate: () => {
          name = ExodusExecutor.workspaceHelpers.scriptName(field.value);
          const invalid = !name || db.saved.some(s =>
            s.id !== (t.saved || t.id) && s.name.toLowerCase() === name.toLowerCase());
          field.setCustomValidity(invalid ? "Use um nome válido e exclusivo." : "");
          if (invalid) field.reportValidity();
          return field.validity.valid;
        },
        Callback: () => cb(name),
      });
    }
    function rename(item) {
      askName("Renomear script", item, (name) => {
        item.name = name;
        const file = db.saved.find((s) => s.id === (item.saved || item.id));
        if (file) {
          file.name = name;
          for (const t of db.tabs) if (t.saved === file.id) t.name = name;
        }
        persist();
        refresh();
      });
    }
    const saving = new Set();
    async function save(t = active(), after) {
      if (!t || saving.has(t.id)) return;
      const file = db.saved.find((f) => f.id === t.saved);
      if (!file) return create(t, false, after);
      saving.add(t.id);
      const previous = { ...file };
      Object.assign(file, { name: t.name, text: t.text, image: t.image });
      if (await persist()) {
        w.Notify("Script salvo", file.name, "success");
        after?.();
      } else Object.assign(file, previous);
      saving.delete(t.id);
      refresh();
    }
    function clear(item = active()) {
      if (!item.text) return w.Notify("Conteúdo vazio", item.name);
      w.Dialog({
        Title: "Limpar conteúdo?",
        Text: item.name + " será mantido, com o texto vazio.",
        Ok: "Limpar",
        Danger: true,
        Callback: () => {
          if (db.saved.includes(item)) {
            item.text = "";
            const t = db.tabs.find((t) => t.saved === item.id);
            if (t && !dirtyBefore(t)) {
              t.text = "";
              snapshots.delete(t.id);
              if (active() === t) editor.open("");
            }
          } else if (item === active()) editor.clear();
          else {
            item.text = "";
            snapshots.delete(item.id);
          }
          persist();
          refresh();
        },
      });
      const original = item.text;
      function dirtyBefore(t) {
        return t.text !== original;
      }
    }
    function erase(file) {
      w.Dialog({
        Title: "Excluir script salvo?",
        Text:
          file.name +
          " será removido da biblioteca. Alterações abertas ficam como rascunho.",
        Danger: true,
        Ok: "Excluir",
        Callback: () => {
          const index = db.saved.indexOf(file);
          if (index < 0) return;
          db.saved.splice(index, 1);
          // Keep every open copy as a draft, even when it was not modified.
          for (const t of db.tabs.filter(t => t.saved === file.id)) {
            delete t.saved;
            t.imported = true;
          }
          persist();
          refresh();
        },
      });
    }
    function exportText(t = active()) {
      if (w.SaveFile) return w.SaveFile(t.name, t.text);
      const a = document.createElement("a");
      a.download = t.name;
      a.href = URL.createObjectURL(new Blob([t.text], { type: "text/plain" }));
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    function importText() {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      input.accept = ".lua,.luau,.txt";
      input.onchange = async () => {
        const imported = [];
        for (const file of input.files) {
          try {
            imported.push(blank(file.name, (await file.text()).replace(/\r\n?/g, "\n"), { imported: true }));
          } catch {
            w.Notify("Não foi possível abrir", file.name, "error");
          }
        }
        if (!imported.length) return;
        db.tabs.push(...imported);
        select(imported.at(-1));
        flush();
      };
      input.click();
    }
    function move(item, target) {
      if (!target || item === target) return;
      const from = db.saved.indexOf(item),
        to = db.saved.indexOf(target);
      if (from < 0 || to < 0) return;
      db.saved.splice(from, 1);
      db.saved.splice(to, 0, item);
      persist();
      refresh();
    }
    function mount(node, cursor, changed) {
      editor = ExodusEditor(
        node,
        (text) => {
          active().text = text;
          schedule();
          changed(active());
        },
        cursor,
      );
      editor.open(active().text);
      window.addEventListener("pagehide", flush, { signal: w.signal });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) flush();
      }, { signal: w.signal });
      w.signal.addEventListener("abort", () => {
        flush().finally(() => store.close());
        editor.destroy();
      });
      flush();
    }
    return {
      configureEditor: (values) => editor?.configure(values),
      searchEditor: (replace) => {
        w.SelectTab("executor");
        editor.focus();
        editor.search(replace);
      },
      closeSearch: () => editor?.closeSearch(),
      switchTab(delta) {
        const index = db.tabs.indexOf(active());
        select(db.tabs[(index + delta + db.tabs.length) % db.tabs.length]);
      },
      db,
      templates,
      active,
      dirty,
      select,
      open,
      create,
      newTab,
      copy,
      close,
      rename,
      save,
      clear,
      erase,
      move,
      exportText,
      importText,
      mount,
      persist,
      flush,
    };
  };
})(ExodusCore);
