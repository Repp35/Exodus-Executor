// Demonstração isolada da biblioteca, sem acesso à área de trabalho do aplicativo.
const demo = (window.demo = ExodusUI.CreateWindow({
  Title: "ExodusUi",
  Author: "Componentes",
  Storage: "exodus.test-all",
}));
const a = demo.AddTab("controls", {
  Title: "Controles",
  Icon: "sliders-horizontal",
});
const line = a.AddRow(),
  left = line.AddSection("Seleção"),
  right = line.AddSection("Entrada");
left.AddToggle("toggle", { Title: "Toggle", Default: true });
left.AddCheckbox("check", { Title: "Checkbox", Default: true });
const galleryTheme = left.AddDropdown("list", {
  Title: "Tema / Dropdown",
  Values: ["Ghost Inc", "Kawaii", "Escuro", "Claro", "Personalizado"],
  Aliases: { Exodus: "Ghost Inc" },
  Callback: (value) =>
    demo.SetTheme(
      value === "Personalizado" ? "Ghost Inc" : value,
      value === "Personalizado" ? demo.Options.color?.Value : undefined,
    ),
});
left.AddSegmented("seg", { Title: "Segmented", Values: ["A", "B", "C"] });
left.AddRate("rate", { Title: "Rate", Default: 4 });
left.AddRateSelector("rateSelection", { Title: "RateSelector", Default: 3 });
right.AddInput("text", { Title: "Input", Default: "Exodus" });
right.AddNumber("n", { Title: "Number", Default: 12 });
right.AddStepper("step", { Title: "Stepper", Default: 8 });
right.AddKeybind("key", { Title: "Keybind" });
right.AddColorpicker("color", {
  Title: "Colorpicker",
  Current: () =>
    getComputedStyle(demo.Root).getPropertyValue("--accent").trim(),
  OnApply: () => galleryTheme.SetValue("Personalizado"),
  Callback: (value) => {
    galleryTheme.SetValue("Personalizado");
    demo.SetAccent(value);
  },
});
right.AddSlider("range", { Title: "Slider", Default: 65, Suffix: "%" });
const t = demo.AddTab("elements", { Title: "Elementos", Icon: "layout-grid" });
const pair = t.AddPair();
pair.AddDisplay("d", { Title: "Display", Default: "Exodus" });
pair.AddReadout("ro", { Title: "Readout", Default: "v0.1.0" });
const row = t.AddRow(),
  first = row.AddSection("Conteúdo"),
  second = row.AddSection("Grupo e filhos");
first.AddLabel("label", { Title: "Label" });
first.AddParagraph("p", {
  Title: "Paragraph",
  Default: "Texto com quebra automática.",
});
first.AddAlert("alert", {
  Title: "Alert",
  Description: "Mensagem de informação",
});
first.AddProgressBar("progress", { Title: "ProgressBar", Default: 74 });
first.AddButton("btn", {
  Title: "Abrir diálogo",
  Callback: () =>
    demo.Dialog({
      Title: "Confirmar?",
      Ok: "Confirmar",
      Callback: () => demo.Notify("Confirmado"),
    }),
});
second
  .AddGroup("group", { Title: "Grupo", Default: true })
  .AddCheckbox("child", { Title: "Checkbox" });
const parent = second.AddToggle("parent", { Title: "Pai" });
parent.AddChildren(true).AddLabel("fixed", { Title: "Sempre visível" });
parent.AddChildren().AddLabel("childLabel", { Title: "Recolhível" });
demo.Options["parent.expanded"].SetValue(true);
const extra = demo.AddTab("states", { Title: "Estados", Icon: "lock" });
const states = extra.AddSection("Estados");
states.AddToggle("locked", { Title: "Bloqueado", Locked: true });
states.AddInput("disabled", {
  Title: "Desabilitado",
  Enabled: false,
  Default: "Exodus",
});
states.AddDivider();
states.AddSpacer(6);
states.AddDropdown("multi", {
  Title: "Seleção múltipla",
  Multi: true,
  Values: ["A", "B", "C"],
  Default: ["A", "C"],
});
states.AddButton("toast", {
  Title: "Exibir toast",
  Callback: () => demo.Notify("ExodusUi", "Notificação de teste"),
});
demo.AddConfigTab();
demo.AddInfoTab();
demo.AddFooterButton({
  Title: "Informações",
  Icon: "information",
  Callback: () => demo.SelectTab("info"),
});
demo.SetTheme(
  galleryTheme.Value === "Personalizado" ? "Ghost Inc" : galleryTheme.Value,
  galleryTheme.Value === "Personalizado"
    ? demo.Options.color?.Value
    : undefined,
);
function showColor() {
  const swatch = demo.Options.color.Element.querySelector(".swatch");
  swatch.style.backgroundColor = getComputedStyle(demo.Root)
    .getPropertyValue("--accent")
    .trim();
}
galleryTheme.OnChanged(showColor);
showColor();
demo.Show();
