# Alpen: integração experimental com o Exodus

O ZIP fornecido contém o código-fonte de uma DLL `module.dll`. O Exodus agora
compila e inclui seu próprio carregador no instalador. Esta integração troca o arquivo global
`Hello.txt` por `Hello_<PID>.txt`, permitindo selecionar um ou mais
clientes no Exodus sem transmitir o mesmo script a todos.

Para gerar um instalador privado no Windows com a DLL do ZIP:

1. Instale Visual Studio 2022 com **Desktop development with C++**, Rust e Node 22.
2. No PowerShell, na raiz do Exodus, execute
   `./integrations/alpen/build-private.ps1 -ZipPath C:\caminho\RobloxExecutor-main.zip`.
3. Instale o resultado de `apps/desktop/src-tauri/target/release/bundle/nsis`.

O script extrai o ZIP, aplica o patch, compila `module.dll` e o injetor e
inclui ambos no instalador local. Ao iniciar, o Exodus encontra a DLL
empacotada e seleciona o modo Alpen automaticamente. A DLL e o arquivo de
configuração privado são ignorados pelo Git. Não publique um pacote com o
payload de terceiros sem antes verificar os direitos de distribuição.

Para desenvolvimento manual, `EXODUS_ALPEN_MODULE_PATH` seleciona uma DLL
compilada e `EXODUS_ENGINE=alpen` ativa esse modo. `EXODUS_INJECTOR_PATH`
continua aceitando um injetor externo que receba o PID como argumento.

O botão Conectar só confirma attach quando a DLL configurada aparece nos
módulos daquele PID. A aba Clientes permite marcar um ou vários processos.
O envio escreve um arquivo por PID; o payload verifica mudanças a cada 25 ms.
Um script repetido recebe um comentário final diferente para disparar a
detecção. Arquivos são substituídos após a gravação completa.

Limites: não há confirmação de que o payload leu, compilou ou executou o
script; envios muito próximos podem se perder durante o polling. Os endereços
em `workspace/core/Roblox/Update.h` são fixos para a build do autor. O
atualizador de compatibilidade não veio no ZIP. Não marque
uma build como compatível só porque a DLL carregou.
