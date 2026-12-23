import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
} from "@codemirror/view";
import { EditorState, Compartment } from "@codemirror/state";
import {
  history,
  historyKeymap,
  defaultKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  searchKeymap,
  highlightSelectionMatches,
  openSearchPanel,
  closeSearchPanel,
} from "@codemirror/search";
import {
  StreamLanguage,
  syntaxHighlighting,
  HighlightStyle,
  bracketMatching,
  indentUnit,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { lua } from "@codemirror/legacy-modes/mode/lua";
const luau = StreamLanguage.define({
  ...lua,
  token(s, state) {
    const token = lua.token(s, state),
      word = s.current();
    if (token === "variable" || token === "builtin") {
      if (/^(continue|export|type|typeof)$/.test(word)) return "keyword";
      if (
        /^(number|boolean|string|any|unknown|never|Vector3|Color3)$/.test(word)
      )
        return "typeName";
      if (s.match(/^\s*\(/, false)) return "builtin";
    }
    if (!token && word === "\x60") {
      s.match(/^(?:\\.|[^\x60\\])*\x60?/);
      return "string";
    }
    return token;
  },
});
const style = HighlightStyle.define(
  [
    [tags.keyword, "keyword"],
    [tags.string, "string"],
    [tags.number, "number"],
    [tags.comment, "comment"],
    [tags.standard(tags.variableName), "function"],
    [tags.typeName, "type"],
    [tags.variableName, "var"],
  ].map(([tag, k]) => ({ tag, color: "var(--syntax-" + k + ")" })),
);
window.ExodusEditor = (parent, onChange, onCursor) => {
  const wrapping = new Compartment();
  let preferences = { wordWrap: true, fontSize: 13 };
  const wrap = () => (preferences.wordWrap ? EditorView.lineWrapping : []);
  const extensions = [
    wrapping.of(wrap()),
    lineNumbers(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    drawSelection(),
    history(),
    bracketMatching(),
    highlightSelectionMatches(),
    indentUnit.of("    "),
    EditorState.tabSize.of(4),
    EditorView.darkTheme.of(true),
    EditorView.contentAttributes.of({
      "aria-label": "Código do script",
      spellcheck: "false",
    }),
    keymap.of([
      ...defaultKeymap,
      ...historyKeymap,
      ...searchKeymap,
      indentWithTab,
    ]),
    luau,
    syntaxHighlighting(style),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) onChange(u.state.doc.toString());
      if (u.selectionSet || u.docChanged) cursor(u.state);
    }),
  ];
  const create = (doc) => EditorState.create({ doc, extensions });
  function cursor(state) {
    let pos = state.selection.main.head,
      line = state.doc.lineAt(pos);
    onCursor(line.number, pos - line.from + 1);
  }
  const view = new EditorView({ state: create(""), parent });
  return {
    view,
    configure(values) {
      Object.assign(preferences, values);
      parent.style.setProperty(
        "--editor-font-size",
        preferences.fontSize + "px",
      );
      view.dispatch({ effects: wrapping.reconfigure(wrap()) });
      view.requestMeasure();
    },
    search(replace = false) {
      openSearchPanel(view);
      if (replace)
        view.dom.querySelector('.cm-search input[name="replace"]')?.focus();
    },
    closeSearch() {
      return closeSearchPanel(view);
    },
    snapshot: () => ({
      state: view.state,
      top: view.scrollDOM.scrollTop,
      left: view.scrollDOM.scrollLeft,
    }),
    open(doc, prev) {
      view.setState(prev?.state || create(doc));
      view.dispatch({ effects: wrapping.reconfigure(wrap()) });
      view.scrollDOM.scrollTop = prev?.top || 0;
      view.scrollDOM.scrollLeft = prev?.left || 0;
      cursor(view.state);
    },
    clear() {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: "" },
      });
    },
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
};
