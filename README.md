<div align="center">
  <img src="apps/desktop/frontend/ui/assets/ghost-logo.png" width="120" alt="Exodus">
  <h1>Exodus Executor</h1>
  <p>Editor, biblioteca e busca de scripts em um aplicativo para desktop.</p>
  <img src="screen/ghost.png" width="840" alt="Interface do Exodus">
</div>

Scripts, ajustes e assets ficam na pasta de dados do Exodus e permanecem entre atualizações.

## Windows

Baixe apenas `Exodus.exe` na release. Ao abrir, ele prepara o aplicativo e o
motor na pasta local do Windows e abre a interface, sem assistente de instalação.
Nas próximas aberturas, o aplicativo consulta atualizações assinadas e as aplica
automaticamente. A primeira versão oficial só atualiza depois que uma release
assinada for publicada; builds de teste não consultam o updater.

## Desenvolvimento

Requisitos: Node.js 22+, Rust e os pré-requisitos do Tauri.

```sh
cd apps/desktop
npm ci
npm run dev
```

Veja [desenvolvimento e testes](docs/desenvolvimento.md) e o [guia do Windows](docs/teste-windows.md).
