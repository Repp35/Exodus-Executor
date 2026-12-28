# Desenvolvimento

Requisitos: Node.js 22+, Rust stable, Python 3.12 e ferramentas C++ para builds Windows.

```sh
cd apps/desktop
npm ci
npm run dev
```

A interface está em `apps/desktop/frontend/`; o aplicativo nativo e a persistência, em `apps/desktop/src-tauri/`. `integrations/sol/` prepara o motor incluído no pacote Windows. O instalador NSIS é preparado por `apps/desktop/scripts/package-installer.ps1`.

Para validar alterações locais, rode `npm run stage`, `npm run check`, `npm test` e `npm run check:native` em `apps/desktop/`. O workflow **Qualidade** também testa a primeira instalação no Windows. O instalador baixa WebView2 apenas quando necessário. A distribuição inclui um checksum SHA-256 e as atualizações conservam a verificação de assinatura.

Os dados do usuário ficam na pasta exibida em **Configurações → Pasta de dados**. `scripts/` guarda a biblioteca, `autoexec/` os scripts automáticos, `workspace/` os arquivos do motor e `assets/` as personalizações. Atualizações não apagam esses dados.

O motor confirma o recebimento de um script; isso não comprova sua execução dentro do jogo. A compatibilidade com o cliente precisa ser testada em Windows a cada versão.

Consulte [a revisão de segurança](seguranca.md) para estrutura, correções, limites e diagnóstico dos alertas do Chrome/Defender.
