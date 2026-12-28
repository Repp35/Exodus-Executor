# Testar no Windows

Na execução mais recente do workflow **Qualidade**, baixe o artefato `exodus-windows-<número>` e abra `Exodus.exe`. Ele prepara silenciosamente a interface e o motor incluídos no próprio arquivo. O build de teste não ativa atualizações até a chave de assinatura ser configurada e uma release ser publicada.

1. Abra o aplicativo. Em Configurações, confira a **Pasta de dados**; ela contém `scripts/`, `autoexec/`, `workspace/`, `assets/` e `configs/`.
2. Salve e edite um script na biblioteca, feche e abra novamente o Exodus. O arquivo correspondente em `scripts/` deve preservar o texto. Pesquise um script; a busca local deve funcionar mesmo se a API estiver indisponível.
3. Abra um cliente Roblox no jogo. O processo deve aparecer na janela **Clientes**; o Exodus tenta conectar. Se necessário, use **Conectar** e confira `engine.log` na pasta de dados.
4. Execute um script simples no cliente selecionado. A confirmação de envio indica que o motor aceitou o script; verifique o efeito dentro do jogo.
5. Ative **Auto Execute**, coloque um `.luau` em `autoexec/` e reconecte o cliente. Ele deve rodar uma vez por conexão. No jogo, teste `makefolder`, `writefile` e `readfile`; os arquivos devem aparecer em `workspace/` e sobreviver à reinstalação.
6. Altere `assets/custom.css` ou o papel de parede e confira a atualização visual. Instale uma release assinada mais recente para validar a atualização automática e a preservação dos dados.

O motor depende dos offsets da versão atual do cliente. Se a versão ainda não for suportada, o aplicativo deve mostrar a falha; não trate testes de compilação como prova de execução no jogo.
