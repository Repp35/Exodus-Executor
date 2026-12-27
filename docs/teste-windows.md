# Testar o Exodus no Windows

O workflow `Qualidade` compila o aplicativo no Windows e anexa o artefato
`exodus-windows-test-<número>` à execução no GitHub Actions. Baixe o ZIP
da execução do branch `improvement/pr-consolidated`. Ele contém:

- `exodus-desktop.exe`: aplicativo sem instalador;
- `Exodus Executor_0.1.0_x64-setup.exe`: instalador NSIS.

O aplicativo usa WebView2. A interface, o editor, a biblioteca de scripts,
o catálogo e a detecção de processos podem ser testados com esse build.
O instalador público inclui a interface e o injetor, mas não a DLL Alpen de terceiros.

Para testar o fluxo experimental Alpen, compile a DLL do ZIP fornecido pelo
usuário com `integrations/alpen/build-private.ps1` no Windows. Esse processo
inclui o payload e o carregador no instalador privado, sem configuração manual
de caminhos. Consulte `integrations/alpen/README.md`.

Quando o motor estiver indisponível, o Exodus informa isso na interface.
O resultado `accepted` confirma apenas o envio, não a conclusão do script.
