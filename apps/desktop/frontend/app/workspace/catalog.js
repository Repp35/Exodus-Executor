// Textos locais para edição. Nenhum conteúdo é interpretado pelo aplicativo.
ExodusExecutor.catalog = [
  [
    "Paleta",
    "Cores e temas",
    "palette",
    '-- Paleta\nlocal cores = {\n    fundo = "#110C1C",\n    destaque = "#8F71F7",\n    texto = "#E9F0FF",\n}',
  ],
  [
    "Contador",
    "Números e loops",
    "hash",
    "-- Contador\nfor indice = 1, 5 do\n    print(indice)\nend",
  ],
  [
    "Coleção",
    "Tabelas",
    "box",
    '-- Coleção\nlocal lista = { "Lua", "Sol", "Terra" }\nfor i, nome in ipairs(lista) do\n    print(i, nome)\nend',
  ],
  [
    "Formatar texto",
    "Strings",
    "case-sensitive",
    '-- Formatar texto\nlocal nome = "Exodus"\nlocal titulo = string.upper(nome)',
  ],
  [
    "Coordenadas",
    "Tipos e funções",
    "braces",
    "-- Coordenadas\ntype Ponto = { x: number, y: number }\nlocal origem: Ponto = { x = 0, y = 0 }",
  ],
].map(([title, desc, icon, text], i) => ({
  id: "model" + (i + 1),
  name: title + ".luau",
  desc,
  icon,
  text,
  model: true,
  image: "app/assets/photos/" + (i + 2) + ".jpg",
}));
