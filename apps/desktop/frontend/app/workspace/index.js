(() => {
  ExodusExecutor.workspace = async (w, exec, saved, search) => {
    let refresh = () => {};
    const f = (w.Files = await ExodusExecutor.files(w, () => refresh()));
    const editor = ExodusExecutor.editorPage(w, exec, f);
    ExodusExecutor.clients(w, editor.head);
    const { execute } = ExodusExecutor.engine(w, f);
    const drawList = ExodusExecutor.savedPage(w, saved, f, execute);
    const drawGrid = ExodusExecutor.searchPage(w, search, f, execute);
    refresh = () => {
      editor.refresh();
      if (w.Active === "scripts") drawList();
      if (w.Active === "search") drawGrid();
    };
    ExodusExecutor.workspaceActions(w, f, editor, execute);
    const nav = w.Root.querySelector(".tabbar");
    nav.addEventListener("wheel", (e) => {
      if (e.deltaY && nav.scrollWidth > nav.clientWidth) {
        e.preventDefault();
        nav.scrollLeft += e.deltaY;
      }
    }, { passive: false });
    refresh();
  };
})();
