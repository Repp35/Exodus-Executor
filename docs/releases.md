# Publicação

Atualize a versão em `apps/desktop/package.json`, `apps/desktop/package-lock.json`, `apps/desktop/src-tauri/Cargo.toml`, `apps/desktop/src-tauri/Cargo.lock` e `apps/desktop/src-tauri/tauri.conf.json`.

No GitHub, mantenha `TAURI_SIGNING_PRIVATE_KEY` em Secrets e o conteúdo integral da chave pública em `EXODUS_UPDATER_PUBLIC_KEY` em Variables. A chave pública também deve coincidir com `apps/desktop/src-tauri/tauri.release.conf.json`.

Após o push no `main`, **Qualidade** testa o aplicativo. Se passar, **Release Windows** publica `Exodus.exe`, o pacote de atualização e `latest.json`. O launcher leva o SHA-256 e a URL do instalador da mesma versão; qualquer mudança nesse instalador exige recompilar o launcher. Teste a instalação e a atualização no Windows antes de divulgar a versão.
