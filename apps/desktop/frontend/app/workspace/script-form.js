(({ el, button }) => {
  ExodusExecutor.scriptForm = ({ w, db, blank, persist, refresh, snapshots, active, getEditor, exportText }) => {
    function create(source = null, edit = false, after) {
      if (source instanceof Event) source = null;
      let name,
        content,
        image = source?.image,
        busy = false,
        title;
      const draft = db.tabs.includes(source) ? source : null;
      const exists = (value) =>
        db.saved.some(
          (item) =>
            (!edit || item !== source) &&
            item.name.toLowerCase() === value.toLowerCase(),
        );
      let i = 1;
      while (exists("Script " + i + ".luau")) i++;
      function validate(unique) {
        title = ExodusExecutor.workspaceHelpers.scriptName(name.value);
        const invalid = !title || (unique && exists(title));
        name.setCustomValidity(
          invalid ? "Escolha um nome válido e exclusivo." : "",
        );
        return !busy && name.reportValidity();
      }
      w.Dialog({
        Title: edit
          ? "Editar script"
          : source
            ? "Salvar script"
            : "Novo script",
        Ok: "Salvar",
        Build(d) {
          d.classList.add("scriptForm");
          const header = el("div", "fileHeader", d);
          const cover = button(
            header,
            "Escolher imagem",
            null,
            () => input.click(),
            "cover",
          );
          const input = el("input", "", header);
          input.type = "file";
          input.accept = "image/jpeg,image/png,image/webp";
          input.hidden = true;
          const fields = el("div", "fileFields", header);
          name = el("input", "field", fields);
          name.value = source?.name || "Script " + i + ".luau";
          if (!edit && exists(name.value)) {
            const stem = name.value.replace(/\.(lua|luau|txt)$/i, "");
            const ext = name.value.slice(stem.length) || ".luau";
            let counter = 2;
            while (exists(stem + " (" + counter + ")" + ext)) counter++;
            name.value = stem + " (" + counter + ")" + ext;
          }
          name.required = true;
          name.maxLength = 100;
          name.setAttribute("aria-label", "Nome do script");
          name.oninput = () => name.setCustomValidity("");
          const line = el("div", "photoButtons", fields);
          button(
            line,
            "Escolher foto",
            null,
            () => input.click(),
            "btn",
            "Escolher foto",
          );
          const remove = button(
            line,
            "Remover foto",
            "trash-2",
            () => {
              image = undefined;
              render();
            },
            "plain",
          );
          function render() {
            cover.replaceChildren();
            remove.hidden = !image;
            if (!image) return ExodusCore.icon(cover, "plus");
            const img = el("img", "photo", cover);
            img.alt = "";
            img.referrerPolicy = "no-referrer";
            img.onerror = () => {
              img.remove();
              ExodusCore.icon(cover, "file-code-2");
            };
            img.src = image;
          }
          render();
          const error = el("small", "photoError", fields);
          input.onchange = async () => {
            const file = input.files[0];
            if (!file) return;
            input.value = "";
            busy = true;
            header.inert = true;
            error.textContent = "";
            const url = URL.createObjectURL(file);
            try {
              if (
                !/^image\/(png|jpeg|webp)$/.test(file.type) ||
                file.size > 12 * 1024 * 1024
              )
                throw Error();
              const img = new Image();
              img.src = url;
              await img.decode();
              const canvas = document.createElement("canvas");
              canvas.width = canvas.height = 192;
              const side = Math.min(img.width, img.height);
              canvas
                .getContext("2d")
                .drawImage(
                  img,
                  (img.width - side) / 2,
                  (img.height - side) / 2,
                  side,
                  side,
                  0,
                  0,
                  192,
                  192,
                );
              image = canvas.toDataURL("image/webp", 0.84);
              render();
            } catch {
              error.textContent = "Use PNG, JPG ou WebP de até 12 MB.";
            } finally {
              URL.revokeObjectURL(url);
              busy = false;
              header.inert = false;
            }
          };
          content = el("textarea", "field sourceText", d);
          content.spellcheck = false;
          content.value = source?.text || "";
          content.placeholder = "Conteúdo do script";
          content.setAttribute("aria-label", content.placeholder);
          const exportButton = button(
            d,
            "Salvar como arquivo",
            "download",
            () => {
              if (validate(false))
                exportText({ name: title, text: content.value });
            },
            "btn saveAs",
            "Salvar como arquivo",
          );
          queueMicrotask(() =>
            d.querySelector(".actions")?.prepend(exportButton),
          );
        },
        async Validate() {
          if (!validate(true)) return false;
          const record = edit ? source : blank(title);
          const before = { ...record };
          const linked = draft
            ? [draft]
            : db.tabs.filter((t) => t.saved === record.id);
          const copies = linked.map((t) => ({ ...t }));
          Object.assign(record, { name: title, text: content.value, image });
          if (!edit) db.saved.push(record);
          for (const t of linked) {
            t.name = title;
            t.image = image;
            if (draft) {
              t.saved = record.id;
              t.source = undefined;
              t.imported = false;
            }
            if (draft || t.text === before.text) t.text = record.text;
          }
          if (!await persist()) {
            if (edit) {
              for (const k of Object.keys(record)) delete record[k];
              Object.assign(record, before);
            } else {
              const index = db.saved.indexOf(record);
              if (index >= 0) db.saved.splice(index, 1);
            }
            linked.forEach((t, i) => {
              for (const k of Object.keys(t)) delete t[k];
              Object.assign(t, copies[i]);
            });
            name.setCustomValidity(
              "Espaço insuficiente. Salve como arquivo ou remova a foto.",
            );
            name.reportValidity();
            name.setCustomValidity("");
            return false;
          }
          for (const t of linked) {
            if (copies[linked.indexOf(t)].text !== t.text) {
              snapshots.delete(t.id);
              if (t === active()) getEditor().open(t.text);
            }
          }
          return true;
        },
        Callback() {
          refresh();
          w.Notify("Script salvo", title, "success");
          after?.();
        },
      });
    }
    return create;
  };
})(ExodusCore);
