# Motor de execução: contrato inicial

O Exodus usa Tauri 2 (frontend JavaScript e comandos Rust). Esta branch adiciona a interface técnica entre UI e motor, mas **ainda não executa scripts dentro do Roblox**.

## Contrato

- `engine_status()`: `{ backend, connected, supportsExecution, message }`.
- `engine_clients()`: lista de `{ id, name }` (vazia sem backend).
- `engine_execute(source, clients)`: texto Luau e IDs dos clientes selecionados, retornando `{ accepted, backend, message }` ou erro de validação.
- O frontend usa `ExodusExecutor.engine` em `frontend/app/engine.js`. Não carrega DLLs nem inicia binários.
- Botão principal: aba ativa. Botões das páginas Salvos e Pesquisar: script do item clicado.
- O backend desconectado retorna `accepted: false`: não há sucesso fictício.

## Referências analisadas

- **Xeno**: executor em C++ e UI WPF, com licença Apache-2.0. O próprio README informa detecção e vulnerabilidades. Não é uma DLL compatível diretamente com Tauri.
- **Velocity decompilado**: API C#/.NET e transporte por named pipes, conforme análise estática no repositório. Não equivale a um SDK oficial e não inclui todos os componentes necessários para reconstrução.

## Próximos passos

Definir um provedor confiável, documentar licença e protocolo, implementar ciclo de conexão, informações de cliente, logs estruturados e testes no Windows. Não baixar ou lançar binários de terceiros sem verificação.

## Testes

```sh
cd apps/desktop
npm test
cd src-tauri
cargo test
```

Os testes JavaScript da ponte passaram em Node 22 durante o desenvolvimento. A compilação Rust/Tauri não foi validada neste ambiente.
