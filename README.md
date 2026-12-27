<div align="center">
  <img src="https://raw.githubusercontent.com/Repp35/random-/main/images/Ghost_logo.png" width="160" alt="Ghost Inc.">
  <h1>Exodus Executor</h1>
  <p>Em desenvolvimento · Ghost Inc.</p>
  <img src="screen/ghost.png" width="840" alt="Exodus Executor no tema Ghost">
</div>

Aplicativo desktop em desenvolvimento. A interface, o catálogo e os scripts
salvos são da Exodus Executor. O motor nativo próprio ainda está em
desenvolvimento; referências de outros executores ficam apenas na pesquisa.

[Desenvolvimento](docs/desenvolvimento.md)

Para começar: Node.js 22+, Rust e os pré-requisitos do Tauri.

```sh
cd apps/desktop
npm ci
npm run dev
```

- [Arquitetura, contrato e testes](docs/desenvolvimento.md)
- [Revisão local da PR #9](docs/revisao-pr9.md)
- [Avaliação do Velocity e das referências](docs/avaliacao-velocity.md)

O backend Windows oferece attach por um injetor local configurado pelo usuário e
envio pelo named pipe documentado do Velocity ou pelo arquivo por PID do
[payload Alpen fornecido](integrations/alpen/README.md). O instalador Windows inclui um injetor para o payload Alpen; o modo
Velocity requer um injetor compatível configurado. Detectar clientes não significa
que o payload esteja conectado ou que scripts tenham sido executados.
Veja o contrato e as limitações em [Desenvolvimento](docs/desenvolvimento.md).
