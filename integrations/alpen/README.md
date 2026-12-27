# Alpen: integração experimental com o Exodus

O ZIP fornecido contém o código-fonte de uma DLL `module.dll`, não um
executável para fazer a injeção. Esta integração troca o arquivo global
`Hello.txt` por `Hello_<PID>.txt`, permitindo selecionar um ou mais
clientes no Exodus sem transmitir o mesmo script a todos.

1. Extraia o ZIP fornecido pelo usuário numa pasta de trabalho do Windows.
2. Aplique `per-client-file.patch` na raiz `RobloxExecutor-main` com
   `git apply /caminho/para/per-client-file.patch`, ou faça a alteração
   equivalente em `workspace/utils/FileWatcher.cpp`.
3. Ajuste o `OutDir` de `Alpen.vcxproj` para uma pasta de build própria:
   o projeto fornecido aponta para uma pasta de versões do Roblox de outra
   máquina. Compile a DLL x64 com as dependências já presentes no ZIP.
4. Configure `EXODUS_ENGINE=alpen` e
   `EXODUS_ALPEN_MODULE_PATH=C:\caminho\para\module.dll` antes de iniciar
   o Exodus. O caminho precisa ser o mesmo da DLL carregada no processo.
5. Se houver um injetor local compatível que aceite o PID como argumento,
   configure `EXODUS_INJECTOR_PATH`. Sem ele, o Exodus só reconhece um
   payload que já tenha sido carregado por outro meio.

O botão Conectar só confirma attach quando a DLL configurada aparece nos
módulos daquele PID. A aba Clientes permite marcar um ou vários processos.
O envio escreve um arquivo por PID; o payload verifica mudanças a cada 25 ms.
Um script repetido recebe um comentário final diferente para disparar a
detecção. Arquivos são substituídos após a gravação completa.

Limites: não há confirmação de que o payload leu, compilou ou executou o
script; envios muito próximos podem se perder durante o polling. Os endereços
em `workspace/core/Roblox/Update.h` são fixos para a build do autor. O
injetor e um atualizador de compatibilidade não vieram no ZIP. Não marque
uma build como compatível só porque a DLL carregou.
