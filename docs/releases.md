# Releases

`Exodus.exe` contém o instalador Windows e o motor MIT identificado em `integrations/sol/NOTICE.md`. O usuário abre apenas esse arquivo; a instalação silenciosa acontece uma vez e as atualizações seguintes usam o updater do aplicativo instalado. Antes de publicar, teste a versão contra o cliente Roblox atual em Windows.

1. Gere a chave de atualização: `cd apps/desktop && npx tauri signer generate -w ~/.tauri/exodus.key`. Guarde o arquivo privado fora do repositório.
2. No GitHub, configure `TAURI_SIGNING_PRIVATE_KEY` (secret, conteúdo da chave), `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (secret, se houver senha) e `EXODUS_UPDATER_PUBLIC_KEY` (variable, conteúdo integral de `~/.tauri/exodus.key.pub`).
3. Atualize a versão em `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/Cargo.toml` e `apps/desktop/package.json`, e gere o lockfile com `npm install --package-lock-only`.
4. Após o push no `main`, a execução bem-sucedida do workflow **Qualidade** dispara o workflow de release. Ele cria a tag `vX.Y.Z`, publica `Exodus.exe`, o instalador NSIS usado pelo updater, a assinatura e `latest.json`. Confirme no Windows o comportamento de `Exodus.exe` antes de anunciar a versão.

O Exodus consulta a última release ao abrir e aplica atualizações assinadas. A pasta de dados do usuário não faz parte do instalador.
