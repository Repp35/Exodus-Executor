(({ button, el, icon }) => {
  ExodusExecutor.output = (w, root) => {
    const box = el("section", "output", root),
      head = el("div", "outputHead", box);
    icon(head, "terminal");
    el("b", "", head, "Output");
    const lines = [],
      body = el("div", "logs", box);
    body.role = "log";
    const empty = el("div", "emptyLog", body, "Nenhuma mensagem");
    const copy = button(
      head,
      "Copiar output",
      "copy",
      async () => {
        try {
          await navigator.clipboard.writeText(lines.join("\n"));
          w.Notify("Output copiado");
        } catch {
          const range = document.createRange();
          range.selectNodeContents(body);
          getSelection().removeAllRanges();
          getSelection().addRange(range);
          w.Notify("Texto selecionado", "Use Ctrl+C para copiar.");
        }
      },
      "plain",
    );
    const clear = button(
      head,
      "Limpar output",
      "trash-2",
      () => {
        lines.length = 0;
        body.replaceChildren(empty);
        sync();
      },
      "plain",
    );
    function sync() {
      empty.hidden = !!lines.length;
      clear.disabled = copy.disabled = !lines.length;
    }
    sync();
    return {
      toggle: () => w.SelectTab(w.Active === "output" ? "executor" : "output"),
      append(text, kind = "info") {
        const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 24;
        const value = String(text);
        lines.push(value);
        el(
          "div",
          ["info", "success", "warn", "error"].includes(kind) ? kind : "info",
          body,
          value,
        );
        if (lines.length > 1000) {
          lines.shift();
          body.children[1]?.remove();
        }
        sync();
        if (atBottom) body.scrollTop = body.scrollHeight;
      },
    };
  };
})(ExodusCore);
