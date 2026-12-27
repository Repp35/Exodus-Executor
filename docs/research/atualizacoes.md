# Atualização do motor

Há duas versões independentes: a do Roblox instalado e a do motor da Exodus Executor.
O identificador público do Player Windows pode ser consultado em
`https://clientsettingscdn.roblox.com/v2/client-version/WindowsPlayer`, no campo
`clientVersionUpload`. O cliente em execução pode pertencer a outro canal; a
versão efetiva deve ser lida do caminho/versão do processo, não presumida a
partir do canal padrão.

O Solara 0.1.9c usa um manifest com `version`, `supportedClient` e SHA-256 dos
binários. O código antigo do Xeno lê a versão do nome da pasta do cliente.
Esses mecanismos **detectam** uma mudança, mas não corrigem automaticamente
offsets, bytecode, attach ou outros contratos internos do Roblox.

O `engine_status` lista as pastas instaladas que contêm
`RobloxPlayerBeta.exe` em `installedCandidates`. Isso é diagnóstico local, não
uma confirmação da versão do processo em execução.

Fluxo proposto para a Exodus:

1. Descobrir a versão do processo Roblox selecionado e consultar a versão
   publicada apenas para avisar sobre uma atualização iminente.
2. Procurar um perfil de motor cuja `supportedClient` corresponda ao processo.
3. Baixar um manifest da própria Exodus Executor por HTTPS, verificar sua assinatura,
   conferir o SHA-256 do artefato e preparar a nova build em diretório separado.
4. Ativar a nova build apenas depois de testes de contrato e reinício do motor;
   manter a build anterior para recuperação.
5. Se não existir motor validado, mostrar a incompatibilidade e recusar
   execução. Nunca aplicar offsets de uma versão diferente por aproximação.

Uma atualização de interface pode ser automática com o mecanismo do aplicativo.
Uma atualização do motor requer uma nova implementação própria compatível,
publicada e testada. Os binários históricos de terceiros são referências de
análise e não são distribuídos nem carregados pela Exodus Executor.

Referências: [API de versão do Roblox](https://create.roblox.com/docs/cloud/reference/domains/clientsettings),
[Xeno antigo](https://github.com/tyronetheqt/Xeno/blob/main/Xeno/src/worker.cpp) e
manifests fornecidos em `upload/manifest.*.json`.
