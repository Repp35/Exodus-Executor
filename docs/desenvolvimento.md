# Desenvolvimento

Requisitos: Node.js 22+, Rust stable e os
[pré-requisitos do Tauri](https://v2.tauri.app/start/prerequisites/) para o sistema.
Windows é necessário para validar a descoberta de processos Roblox. A interface
pode ser testada em Linux no navegador, sem motor nativo.

```sh
cd apps/desktop
npm ci
npm run stage
npm run check
npm test
npm run dev
```

## Organização

| Diretório | Responsabilidade |
| --- | --- |
| `frontend/ui` | Componentes, temas e preferências da biblioteca visual |
| `frontend/app/workspace` | Editor, arquivos, catálogo, clientes e ponte com o backend |
| `frontend/app/settings` | Preferências específicas do aplicativo |
| `frontend/desktop` | Integração da janela com Tauri |
| `src-tauri/src/workspace/engine` | Contrato nativo, tipos, validação e descoberta somente leitura |
| `src-tauri/src/desktop` | Janela e persistência nativa |
| `scripts` | Preparação, checagem e captura da interface |
| `tests` | Regressões de lógica e teste integrado da UI |

`preferences.json` é a fonte dos manifests; `npm run stage` regenera os dois
arquivos `generated.js` e monta `dist`. Não edite os arquivos gerados manualmente.
`.editorconfig` define os padrões de texto; Rust é formatado com `cargo fmt`.

## Contrato do motor (versão 1)

A interface acessa o backend exclusivamente por `frontend/app/workspace/engine.js`.
Os comandos são definidos em `src-tauri/src/workspace/engine/mod.rs`.

| Comando | Entrada | Resposta |
| --- | --- | --- |
| `engine_status` | nenhuma | `{ protocolVersion: 1, state, engine, error, installedCandidates, maxSourceBytes }` |
| `engine_clients` | nenhuma | `[{ id: string, name: string, pid: number, version: string ou null, state: "detected" }]` |
| `engine_execute` | `{ source: string, clientIds: string[] }` | `{ accepted: true }` somente após aceitação; erro em caso de falha |

O backend atual **sempre informa `unavailable` e recusa execução**. Nenhum caminho
atual produz `{ accepted: true }`. Descobrir um processo ou a pasta de uma
instalação não confirma compatibilidade, conexão ou execução.

A entrada aceita no máximo 1 MiB de código UTF-8, de 1 a 64 PIDs positivos,
canônicos e sem duplicação. A validação nativa independe da interface. Uma
implementação futura também precisará verificar se cada cliente ainda existe e
está disponível; os dados de descoberta podem ficar desatualizados.

A ponte agrupa consultas simultâneas, bloqueia envios concorrentes e ignora
respostas depois do fechamento da janela. Cancelar a UI não cancela uma operação
nativa já enviada. Uma confirmação de recebimento não prova a conclusão do script.

As preferências de automação ainda sem implementação aparecem desabilitadas.
Novas instalações começam com essas opções desligadas; preferências existentes
são preservadas, mas não executam ações. A [avaliação do Velocity](avaliacao-velocity.md)
explica por que as referências não foram conectadas como um motor pronto.

## Busca de scripts

A aba combina resultados locais com a API pública do ScriptBlox. Consultas com
pelo menos dois caracteres têm debounce de 350 ms, cancelamento da consulta
anterior e timeout de 10 segundos, inclusive durante leitura da resposta.

As respostas têm limite de 4 MiB e de 20 resultados normalizados. Scripts acima
de 1 MiB, vazios, pagos, corrigidos (`isPatched`) ou sem tipo gratuito explícito
são descartados. Identificadores são deduplicados; títulos viram nomes de arquivo
válidos; metadados são renderizados como texto. A rede não recebe cookies nem
referer. Falhas de rede mantêm a busca local disponível. A busca nunca executa o
conteúdo automaticamente. CORS e disponibilidade real do serviço dependem do
provedor; o teste integrado usa respostas controladas.

A CSP permite scripts locais, conexão ao IPC Tauri e ao ScriptBlox. Imagens HTTPS
são permitidas para capas; estilos inline permanecem necessários ao editor e às
animações. O teste da UI aplica a mesma política por cabeçalho HTTP, mas não
substitui a validação no WebView2 nativo.

## Verificação

```sh
npm run stage
npm run check
npm test
npx playwright install chromium
npm run test:ui
npm run check:native
npm run build
```

`test:ui` inicia um servidor efêmero local e usa um perfil de navegador isolado.
Para usar um Chromium já instalado, configure `EXODUS_CHROMIUM_PATH`. A captura
fica em `apps/desktop/test-results/workspace.png`, ignorada pelo Git.

`check:native` executa rustfmt e cargo test com lockfile. O workflow
`.github/workflows/quality.yml` verifica frontend/UI no Linux e testes/build
nativos no Windows. O workflow de capturas existente permanece separado.

Limitações e resultados desta revisão: [revisão da PR #9](revisao-pr9.md).
