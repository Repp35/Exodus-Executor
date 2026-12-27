# Desenvolvimento

Para abrir o aplicativo em modo de desenvolvimento, instale Node.js, Rust e as dependências do Tauri para o seu sistema. [Pré-requisitos do Tauri](https://v2.tauri.app/start/prerequisites/)

Rode os comandos na raiz do repositório.

```sh
cd apps/desktop
npm ci
npm run dev
```

## Integração experimental com Xeno (Windows)

O Exodus lista processos `RobloxPlayerBeta.exe` e envia o script aos PIDs selecionados pela API local do [Xeno](https://github.com/tyronetheqt/Xeno), na porta `127.0.0.1:19283`. Inicie uma versão do Xeno obtida e compilada por você antes de usar **Executar**; a DLL, o injetor e os binários de terceiros não fazem parte deste repositório. Abra **Clientes** para conferir os processos marcados. Os botões **Executar** das listas usam o conteúdo do respectivo script, enquanto o botão principal usa a aba aberta.

O backend valida a sintaxe pelo endpoint `/compilable` e confirma o envio pelo status HTTP de `/loadstring`. O Xeno pode responder HTTP 200 mesmo quando a execução interna falha; por isso o Exodus informa **Enviado** e não confirma a execução dentro do jogo. A comunicação local do Xeno não autentica clientes: execute somente software local em que você confia. A análise decompilada do Velocity foi consultada como referência, sem copiar seus binários ou incorporar seu injetor.
