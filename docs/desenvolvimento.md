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
| `frontend/app/workspace/search` | Busca local e provedor de catálogo online |
| `frontend/app/settings` | Preferências específicas do aplicativo |
| `frontend/desktop` | Integração da janela com Tauri |
| `src-tauri/src/workspace/engine` | Contrato nativo, descoberta, attach externo e transporte por named pipe |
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
| `engine_clients` | nenhuma | `[{ id: string, name: string, pid: number, version: string ou null, state: "detected" ou "attached" }]` |
| `engine_attach` | `{ clientId: string }` | `{ attached: true }` após detectar o canal ou módulo do cliente |
| `engine_execute` | `{ source: string, clientIds: string[] }` | `{ accepted: true }` somente após aceitação; erro em caso de falha |

No modo Velocity, configure `EXODUS_INJECTOR_PATH` para um executável local compatível
que aceite um PID decimal como argumento. O attach inicia esse executável e
aguarda até 15 segundos pelo pipe
`\\.\pipe\uoQcySKXSUxxJNpVQyatpHQwYoGfhcbh_<pid>`.
O caminho também funciona com um payload já conectado por outro host. Clientes
com pipe disponível aparecem como `attached`; a UI oferece Conectar para os
demais. O Exodus tenta conectar cada cliente detectado automaticamente e
recua 30 segundos após falhas; o botão Conectar continua disponível para
uma tentativa manual. A bolinha da barra fica verde somente quando um
cliente confirma o attach e volta a cinza quando não há cliente conectado.

O transporte envia o script codificado em Base64 ao pipe, conforme a API
decompilada do Velocity. `{ accepted: true }` indica que os bytes foram escritos,
não que o Luau terminou ou sequer começou. **Este projeto ainda não contém o
injetor PoolParty, as modificações de proteção nem o payload interno do Velocity.**
O injetor externo precisa verificar a versão do Roblox e fornecer um payload
compatível. Sem ele, não há execução no Roblox. Não baixe binários
automaticamente nem interprete a saída do processo como prova de attach.

Para o payload Alpen do ZIP fornecido, a
[integração experimental](../integrations/alpen/README.md) usa
`EXODUS_ENGINE=alpen`. Nesse modo, o injetor incluído no instalador recebe
o PID selecionado e a DLL, e os clientes só ficam `attached` quando
o módulo aparece no processo. O script de build privado compila o payload e
o inclui no instalador; um instalador sem esse payload ainda pode usar
`EXODUS_ALPEN_MODULE_PATH` para apontar para uma DLL compilada. O
Exodus escreve `Hello_<PID>.txt` para cada cliente selecionado. O arquivo original `Hello.txt`
seria lido por todos os clientes e não permite seleção segura. O recibo
de envio continua sendo apenas a confirmação de gravação local.

A entrada aceita no máximo 1 MiB de código UTF-8, de 1 a 64 PIDs positivos,
canônicos e sem duplicação. A validação nativa independe da interface. Uma
implementação futura também precisará verificar se cada cliente ainda existe e
está disponível; os dados de descoberta podem ficar desatualizados.

A ponte agrupa consultas simultâneas, bloqueia envios concorrentes e ignora
respostas depois do fechamento da janela. Cancelar a UI não cancela uma operação
nativa já enviada. Descoberta, conexão e envio usam tarefas nativas separadas
para não bloquear a interface durante a espera do cliente. Uma confirmação de
recebimento não prova a conclusão do script.

As demais preferências de automação sem implementação aparecem desabilitadas.
Novas instalações começam com essas opções desligadas. O protocolo do pipe foi
extraído da [análise do Velocity](https://github.com/ujjal-saha/velocity-reverse-eng);
o monitor de clientes foi inspirado no
[Xeno](https://github.com/tyronetheqt/Xeno).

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

Notas históricas de implementação estão em `docs/archive/`; a documentação
acima descreve o contrato atual.
