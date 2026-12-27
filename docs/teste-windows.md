# Testar o Exodus no Windows

O workflow `Qualidade` compila o aplicativo no Windows e anexa o artefato
`exodus-windows-test-<número>` à execução no GitHub Actions. Baixe o ZIP
da execução do branch `improvement/pr-consolidated`. Ele contém:

- `exodus-desktop.exe`: aplicativo sem instalador;
- `Exodus Executor_0.1.0_x64-setup.exe`: instalador NSIS.

O aplicativo usa WebView2. A interface, o editor, a biblioteca de scripts,
o catálogo e a detecção de processos podem ser testados com esse build.
Um EXE isolado não inclui um injetor nem uma DLL de payload.

Para testar o fluxo experimental Alpen, compile a DLL do ZIP fornecido pelo
usuário com o patch em `integrations/alpen/per-client-file.patch`, configure
`EXODUS_ENGINE=alpen` e `EXODUS_ALPEN_MODULE_PATH` para a DLL compilada.
O attach automático exige ainda um injetor local compatível configurado em
`EXODUS_INJECTOR_PATH`. Consulte `integrations/alpen/README.md`.

Quando o motor estiver indisponível, o Exodus informa isso na interface.
O resultado `accepted` confirma apenas o envio, não a conclusão do script.
