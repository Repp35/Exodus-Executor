# Revisão local da PR #9

Base: [PR #9 — Base do motor Exodus e busca de scripts](https://github.com/Repp35/Exodus-Executor/pull/9).
Head revisado: `70dbcdc496c99d84dff667690c6787ed9bd69c07`.
Base da PR: `99662028c0c7c8e4227106c0ec7b587667a5148f`.
Branch local: `local/pr9-review`. Revisão em 27/12/2026.

A PR #9 era a PR aberta mais recente. A #6 também estava aberta, mas não foi
usada como base. A #9 não tinha revisões submetidas; havia apenas um comentário
automático informando que o bot não revisara o draft.

## Resultado e escopo

Foram revisados o diff da PR, os fluxos de editor/arquivos/configuração, a ponte
JS/Rust, descoberta de processos, busca remota, configuração Tauri, dependências,
workflows e documentação. A implementação local melhora esses pontos, mas o
produto continua sem motor funcional. A PR ainda não demonstra execução no Roblox.

Nenhuma alteração foi enviada ao GitHub. As referências externas foram lidas
para avaliar compatibilidade e proveniência, sem copiar componentes para o produto.

## Achados tratados

| Prioridade | Achado | Correção local |
| --- | --- | --- |
| Alta | O bloqueio de envio era ativado depois de operações assíncronas: cliques simultâneos podiam enviar duas vezes | Bloqueio antes do primeiro `await`, liberado em `finally`; teste de concorrência |
| Alta | Respostas pendentes podiam atualizar uma janela encerrada ou continuar o fluxo de envio | Verificação de ciclo de vida após cada espera; descarte das respostas tardias |
| Alta | Qualquer retorno resolvido de `engine_execute` virava sucesso visual | Contrato exige `{ accepted: true }`; ausência/recusa não gera sucesso |
| Média | Consultas de estado concorrentes podiam criar intervalos duplicados ou produzir estado inconsistente | Consultas de estado/clientes compartilham a operação em andamento; limpeza no encerramento |
| Média | Busca remota não tinha timeout nem limite de corpo | Timeout de 10 s e leitura limitada a 4 MiB, incluindo respostas sem Content-Length |
| Média | Dados externos podiam trazer metadados inválidos, scripts enormes, IDs repetidos e nomes incompatíveis com arquivos | Normalização, limite de código UTF-8, deduplicação, nomes válidos e tipo gratuito explícito |
| Média | Binding Win32 manual duplicava estruturas e assinaturas; enumeração não distinguia fim normal de erro | `windows-sys`, guard de ownership de handles, tratamento de erro e ordenação estável por PID |
| Média | Backend aceitava qualquer vetor de IDs para chegar ao stub | Validação nativa de tamanho, quantidade, formato, faixa e duplicação de PIDs |
| Média | Configuração Tauri não estabelecia CSP | Política explícita para scripts, IPC, busca, imagens e recursos; verificação no navegador |
| Média | Preferências de automação sem implementação eram editáveis e ativadas por padrão | Controles desabilitados com explicação; novos perfis começam com essas preferências desligadas |
| Média | Verificações existentes não rodavam em PR e faltava um teste integrado da busca | Workflow de qualidade, testes de regressão e teste real de UI com rede controlada |
| Baixa | Contrato documentado divergia das respostas e citava ferramentas ausentes como característica permanente | Documentação reescrita com contrato, comandos reproduzíveis e limitações por ambiente |
| Baixa | Formatação Rust e configuração editorial inconsistentes | `cargo fmt`, `.editorconfig`, `.gitattributes` e checagem de sintaxe/referências |

## Organização e compatibilidade

`workspace/engine.rs` foi dividido em `engine/mod.rs`, `types.rs`, `validation.rs`,
`installations.rs` e `clients.rs`. Comandos, DTOs, validação e descoberta possuem
responsabilidades separadas. A UI continua usando uma única ponte JS.

O contrato agora publica `protocolVersion: 1` e `maxSourceBytes`. Como não existia
motor que aceitasse envios, não há caminho funcional anterior de execução a
preservar. Qualquer provedor futuro precisa retornar a confirmação explícita.

Os dados do workspace e as preferências existentes permanecem no formato atual.
A revisão não migra bibliotecas nem descarta rascunhos. A suíte mantém cobertura
de centenas de scripts, abas e recuperação de registros legados inválidos.

Somente o teste integrado depende de Playwright. Dependências JS permanecem de
desenvolvimento; não há carregamento remoto de código na interface. Rust usa
`serde` para DTOs e `windows-sys` somente no target Windows; os lockfiles foram
atualizados sem atualização geral de dependências.

## Validação local

- `npm ci`: instalação concluída.
- `npm run stage`: frontend e manifests gerados.
- `npm run check`: 50 arquivos JS, JSON e referências locais dos HTMLs válidos.
- `npm test`: 22 testes passaram (12 na revisão original).
- `npm run test:ui` com Chromium instalado: busca, resultados fora de ordem,
  abertura de script, gravação de biblioteca, recarga, falha de rede, conteúdo
  externo renderizado como texto, estado indisponível, temas e viewports.
- CSP aplicada no servidor de teste: nenhuma violação nos fluxos verificados.
- Validação Rust isolada: 2 testes passaram para tamanho UTF-8 e PIDs.
- `cargo check` dos módulos Rust de tipos, validação, instalações e descoberta,
  compilados em crate isolada para `x86_64-pc-windows-gnu`: passou. Não inclui
  macros/comandos Tauri nem verifica comportamento em runtime Windows.
- `cargo fmt --check`: formatação validada.
- `npm audit`: nenhum advisory reportado pelo registro na consulta desta revisão.
- `git diff --check`: sem erros de whitespace.

O teste integrado usa respostas ScriptBlox controladas. Não comprova CORS,
disponibilidade ou conteúdo real do serviço. A checagem de viewports cobre
360, 840 e 1280 px e não equivale a uma auditoria completa de acessibilidade.

A compilação completa para Windows foi tentada em Linux e ficou bloqueada no
build do Tauri por ausência de `x86_64-w64-mingw32-windres`. Não foi gerado nem
executado um aplicativo Windows. O workflow novo inclui testes e build no
Windows, mas não foi disparado porque o trabalho é exclusivamente local.

## Pendências relevantes

1. **Motor indisponível:** `engine_status` continua retornando `unavailable` e
   `engine_execute` sempre retorna erro. A revisão não deve ser apresentada como
   entrega de um executor funcional.
2. **Validação Windows:** falta executar o aplicativo com WebView2, testar
   enumeração de processos, permissões, atalhos, diálogos de arquivo, fechamento
   e persistência nativa. A checagem de navegador não substitui isso.
3. **Referências:** não foi identificado um SDK oficial de Velocity pronto para
   esta integração. A [avaliação documental](avaliacao-velocity.md) detalha
   diferenças de runtime, versões, dependências, atualizador e licenças.
4. **Distribuição:** não foram produzidos instaladores, assinatura de código ou
   evidência de publicação. O repositório também não declara uma licença própria
   na raiz; essa escolha cabe ao titular antes de distribuir como open source.
5. **Cobertura:** não houve auditoria completa dos binários vendorizados, do
   backend de armazenamento nem do serviço ScriptBlox. Auditoria npm sem alertas
   não demonstra ausência de vulnerabilidades nesses componentes.
