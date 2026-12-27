# Desenvolvimento

Para abrir o aplicativo em modo de desenvolvimento, instale Node.js, Rust e as dependências do Tauri para o seu sistema. [Pré-requisitos do Tauri](https://v2.tauri.app/start/prerequisites/)

Rode os comandos na raiz do repositório.

```sh
cd apps/desktop
npm ci
npm run dev
```

## Motor Windows

O Exodus carrega `Xeno.dll` do mesmo diretório que o executável Windows. Compile a DLL x64 a partir do [código do Xeno](https://github.com/tyronetheqt/Xeno) e coloque-a ao lado do `exodus-desktop.exe` (no desenvolvimento, junto ao binário gerado pelo Tauri). A interface lista os clientes encontrados, permite selecionar processos e envia o texto da aba ativa usando as exportações `Initialize`, `GetClients` e `Execute` do Xeno. O projeto do Xeno tem licença Apache-2.0; preserve seus avisos de licença ao distribuí-lo.

O motor original contém offsets de uma versão antiga do Roblox e o próprio autor indica que ele é detectado. Esta integração não atualiza offsets, não baixa binários e não garante que a DLL funcione com clientes atuais. Em Linux, a interface continua disponível, mas a execução requer Windows. Os controles de automação ainda não têm implementação no motor.

O código decompilado do Velocity foi usado apenas como referência de arquitetura; ele depende de binários baixados por um atualizador externo e não é incluído no aplicativo.
