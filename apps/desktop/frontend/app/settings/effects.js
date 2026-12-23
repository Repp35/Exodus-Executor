(() => {
  ExodusExecutor.applyExecutorPreferences = (w) => {
    const track = (id, fn) => {
      fn(w.Options[id].Value);
      w.Options[id].OnChanged(fn);
    };
    track("editorFontSize", (v) => w.Files.configureEditor({ fontSize: v }));
    track("wordWrap", (v) => w.Files.configureEditor({ wordWrap: v }));
    track("keyMin", (v) =>
      ExodusCore.label(
        w.Root.querySelector("#btn-min"),
        "Minimizar (" + v + ")",
      ),
    );
    track("keyExec", (v) =>
      ExodusCore.label(w.Root.querySelector("#play"), "Executar (" + v + ")"),
    );

  };
})();
