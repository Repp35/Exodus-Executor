# Desenvolvimento

Requisitos: Node.js 22+, Rust stable e os [pré-requisitos do Tauri](https://v2.tauri.app/start/prerequisites/). O motor e a descoberta de clientes exigem Windows; a interface pode ser testada no navegador em Linux.

```sh
cd apps/desktop
npm ci
npm run stage
npm run check
npm test
npm run dev
```

## Estrutura

| Caminho | Função |
| --- | --- |
| `apps/desktop/frontend/ui/` | Componentes visuais |
| `apps/desktop/frontend/app/` | Editor, biblioteca, busca, configurações e clientes |
| `apps/desktop/src-tauri/src/workspace/` | Persistência, descoberta e execução |
| `apps/desktop/src-tauri/src/desktop/` | Janela, dados do usuário, assets e atualizações |
| `integrations/sol/` | Adaptador e empacotamento do motor MIT fixado em uma revisão |
| `apps/desktop/tests/` | Testes de interface, armazenamento, busca e contrato do motor |

`frontend/app/preferences.json` e `frontend/ui/preferences.json` são as fontes dos manifests. `npm run stage` atualiza os arquivos gerados e monta `dist/`; Rust é formatado com `cargo fmt`.

## Contrato nativo

O frontend usa `frontend/app/workspace/engine.js`; o backend expõe `engine_status`, `engine_clients`, `engine_attach`, `engine_execute` e `engine_auto_execute`. O aplicativo encontra o motor empacotado como recurso, inicia um processo auxiliar com transporte JSON por stdin/stdout e usa a pasta de dados em `EXODUS_DATA_DIR`.

O adaptador confirma conexão e aceitação pelo motor, mas a confirmação de envio não comprova a conclusão do script dentro do jogo. Cada requisição aceita até 1 MiB de texto UTF-8. O build público atende um cliente Roblox por vez. A integração opcional para testes privados está isolada em `integrations/alpen/` e não entra no instalador público.

A biblioteca grava cada script salvo em `scripts/`, com abas e metadados em `configs/session.json`. Arquivos criados pelo jogo ficam em `workspace/`. `autoexec/` contém os arquivos enviados uma vez após a conexão; `assets/` contém estilo e papel de parede editáveis.

## Build e verificação

O workflow `Qualidade` executa testes de frontend no Linux e testa, empacota e compila o instalador no Windows. `integrations/sol/build.ps1` prepara a fonte MIT fixada, cria o processo auxiliar e adiciona licenças ao pacote. O teste `integrations/sol/smoke.py` verifica o processo e a ponte de arquivos sem depender de um cliente Roblox.

```sh
cd apps/desktop
npm run stage
npm run check
npm test
npx playwright install chromium
npm run test:ui
npm run check:native
```

O teste final no jogo está em [teste no Windows](teste-windows.md). A publicação de versões assinadas está em [releases](releases.md). Pesquisas e revisões antigas ficam em `docs/research/` e `docs/archive/`.
