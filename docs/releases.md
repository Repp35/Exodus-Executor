# Publicar uma versão

1. Gere uma chave Tauri uma única vez com `cd apps/desktop && npx tauri signer generate -w ~/.tauri/exodus.key`. Guarde a chave privada fora do repositório.
2. Configure `TAURI_SIGNING_PRIVATE_KEY` (conteúdo da chave privada) e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` como secrets no GitHub Actions; configure `EXODUS_UPDATER_PUBLIC_KEY` (conteúdo do arquivo `.pub`) como variable. Não troque a chave pública entre versões sem planejar a migração dos usuários.
3. Atualize a versão em `apps/desktop/package.json`, `apps/desktop/src-tauri/Cargo.toml` e `apps/desktop/src-tauri/tauri.conf.json`; mescle em `main` após a CI. Crie a tag `vX.Y.Z` nesse commit.
4. O workflow da tag gera o instalador NSIS assinado, `latest.json` e a GitHub Release. Teste instalação e atualização em Windows antes de divulgar.

O instalador é o único EXE distribuído. A primeira execução cria a pasta de dados do usuário. O app consulta a release mais recente ao iniciar; sem internet, prossegue com a versão instalada. Builds de teste não recebem a chave de produção e não aplicam atualizações.
