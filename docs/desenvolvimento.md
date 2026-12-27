# Desenvolvimento

Para abrir o aplicativo em modo de desenvolvimento, instale Node.js, Rust e as dependências do Tauri para o seu sistema. [Pré-requisitos do Tauri](https://v2.tauri.app/start/prerequisites/)

Rode os comandos na raiz do repositório.

```sh
cd apps/desktop
npm ci
npm run dev
```

## Motor de execução

A interface conversa apenas com `frontend/app/workspace/engine.js`. Esse módulo
usa três comandos Tauri implementados em `src-tauri/src/workspace/engine.rs`:

| Comando | Entrada | Saída |
| --- | --- | --- |
| `engine_status` | nenhuma | `{ state: "unavailable" | "ready", profile }` |
| `engine_clients` | nenhuma | lista de `{ id: string, name: string }` |
| `engine_execute` | `{ source: string, clientIds: string[] }` | confirmação do envio ou erro |

O motor nativo será desenvolvido pela Exodus Executor. Hoje o backend informa
`unavailable` e recusa execução. A interface não carrega binários do Solara ou
do Xeno. No Windows, `engine_clients` já descobre processos
`RobloxPlayerBeta.exe` com Toolhelp32 e consulta seu caminho para obter um
candidato à versão. Isso não faz attach nem confirma execução. `engine_status`
também lista instalações locais como diagnóstico.

O contrato Tauri separa UI e motor. O futuro driver da Exodus deverá validar a
versão do processo, o estado dos clientes e a aceitação real do script antes de
retornar `ready` ou sucesso. Detalhes de uma atualização ficam no driver e em
perfis próprios, sem alterar editor, catálogo ou scripts salvos. A pesquisa de
terceiros está em [`docs/references`](references/solara-019c.json) e no
[relatório histórico](solara-019c-verificacao.md).

Rode `npm test` em `apps/desktop` para conferir o fluxo de seleção e envio.
É necessário compilar e testar o backend nativo no Windows quando o driver
próprio existir. Esta máquina não tem Cargo, Wine ou Windows; os testes de
JavaScript verificam apenas o contrato da interface.

## Busca de scripts

A aba de pesquisa combina scripts locais com resultados do ScriptBlox quando a
consulta tem pelo menos dois caracteres. O módulo `frontend/app/workspace/scriptblox.js`
usa a [API pública de busca](https://docs.scriptblox.com/docs/scripts/search). A busca online
espera 350 ms após a digitação, cancela a requisição anterior e mantém os
resultados locais se a rede falhar. Scripts da comunidade são abertos ou salvos
por escolha do usuário; a pesquisa não executa scripts automaticamente.
Outras APIs avaliadas constam em [`docs/apis-busca-scripts.md`](apis-busca-scripts.md).
