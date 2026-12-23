(({ storage, button, el }) => {
  ExodusExecutor.files = (w, refresh) => {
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
    const stored = storage.get(key, null);
    const usable = (t) =>
      t &&
      typeof t.name === "string" &&
      typeof t.id === "string" &&
      typeof t.text === "string";
    const db =
      Array.isArray(stored?.saved) &&
      stored.saved.every(usable) &&
      Array.isArray(stored.tabs) &&
      stored.tabs.length &&
      stored.tabs.every(usable)
        ? stored
        : { saved: [], tabs: [fromModel(templates[0])], active: null };
    if (w.ExecutorPreferences?.restoreTabs === false) {
      db.tabs = [fromModel(templates[0])];
      db.active = null;
    }
    db.active = db.tabs.find((t) => t.id === db.active)?.id || db.tabs[0]?.id;
    for (const item of [...db.tabs, ...db.saved]) {
      if (/^(?:executor\/)?assets\/photos\/[1-6]\.jpg$/.test(item.image || ""))
        item.image = "app/" + item.image.replace(/^executor\//, "");
    }
    const snapshots = new Map();
    let editor,
      timer,
      failed = false;
    const active = () => db.tabs.find((t) => t.id === db.active);
    function persist() {
      clearTimeout(timer);
      const ok = storage.set(key, db);
      if (!ok && !failed)
        w.Notify(
          "Sem espaço local",
          "Exporte o texto antes de fechar.",
          "error",
        );
      failed = !ok;
      return ok;
    }
    function dirty(t) {
      const saved = db.saved.find((x) => x.id === t.saved);
      return saved
        ? saved.text !== t.text || saved.name !== t.name
        : t.text !== (templates.find((x) => x.id === t.source)?.text || "") ||
            !!t.imported;
    }
    function select(t) {
      if (editor && active() && t !== active())
        snapshots.set(db.active, editor.snapshot());
      if (!db.tabs.includes(t)) db.tabs.push(t);
      const changed = t !== active();
      db.active = t.id;
      w.SelectTab("executor");
      if (changed) editor.open(t.text, snapshots.get(t.id));
      persist();
      refresh();
      editor.focus();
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
    function close(t) {
      function drop() {
        const idx = db.tabs.indexOf(t),
          was = t === active();
        db.tabs.splice(idx, 1);
        snapshots.delete(t.id);
        if (!db.tabs.length) db.tabs.push(blank("Script 1.luau"));
        if (was) {
          db.active = null;
          select(db.tabs[Math.max(0, idx - 1)]);
        } else {
          persist();
          refresh();
        }
      }
      if (dirty(t))
        w.Dialog({
          Title: "Descartar alterações?",
          Text: t.name,
          Ok: "Descartar",
          Danger: true,
          Callback: drop,
        });
      else drop();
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
          name = field.value.trim();
          if (name && !/\.(luau|lua|txt)$/i.test(name)) name += ".luau";
          const invalid =
            !name ||
            /[\\/:*?"<>|]/.test(name) ||
            /^\.+$/.test(name) ||
            db.saved.some(
              (s) =>
                s.id !== (t.saved || t.id) &&
                s.name.toLowerCase() === name.toLowerCase(),
            );
          if (invalid) {
            field.setCustomValidity("Use um nome válido e exclusivo.");
            field.reportValidity();
          }
          return !invalid;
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
    function save(t = active()) {
      const file = db.saved.find((f) => f.id === t.saved);
      if (!file) return create(t);
      const previous = { ...file };
      Object.assign(file, { name: t.name, text: t.text, image: t.image });
      if (persist()) w.Notify("Script salvo", file.name, "success");
      else Object.assign(file, previous);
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
          } else editor.clear();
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
          const t = db.tabs.find((t) => t.saved === file.id);
          const changed = t && dirty(t);
          db.saved.splice(db.saved.indexOf(file), 1);
          if (t) {
            if (changed) {
              delete t.saved;
              t.imported = true;
            } else {
              t.text = "";
              delete t.saved;
              delete t.imported;
              close(t);
            }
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
        for (const f of input.files) {
          try {
            select(
              blank(f.name, (await f.text()).replace(/\r\n?/g, "\n"), {
                imported: true,
              }),
            );
          } catch {
            w.Notify("Não foi possível abrir", f.name, "error");
          }
        }
      };
      input.click();
    }
    function move(item, target) {
      if (!target || item === target) return;
      const from = db.saved.indexOf(item),
        to = db.saved.indexOf(target);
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
          clearTimeout(timer);
          timer = setTimeout(persist, 160);
          changed(active());
        },
        cursor,
      );
      editor.open(active().text);
      window.addEventListener("pagehide", persist, { signal: w.signal });
      w.signal.addEventListener("abort", () => {
        persist();
        editor.destroy();
      });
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
    };
  };
})(ExodusCore);
