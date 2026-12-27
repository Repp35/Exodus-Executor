# Testar o Exodus no Windows

O workflow `Qualidade` compila o aplicativo no Windows e anexa o artefato
`exodus-windows-test-<número>` à execução no GitHub Actions. Baixe o ZIP
da execução mais recente do branch `main`. Ele contém:

- `Exodus Executor_0.1.0_x64-setup.exe`: instalador NSIS com a interface,
  o injetor e o payload Alpen.

O aplicativo usa WebView2. A interface, o editor, a biblioteca de scripts,
o catálogo e a detecção de processos podem ser testados com esse build.
O instalador de teste inclui a DLL compilada do código Alpen fixado no workflow.

Instale e abra o Roblox. O Exodus detecta o processo e tenta conectar
automaticamente. Se a conexão falhar, selecione o cliente e clique em Conectar
para tentar novamente. O app procura o payload empacotado, seleciona o modo Alpen
e usa seu injetor para carregar a DLL naquele PID. Consulte
`integrations/alpen/README.md` para limitações de compatibilidade.

Quando o motor estiver indisponível, o Exodus informa isso na interface.
O resultado `accepted` confirma apenas o envio, não a conclusão do script.
