# Publicar uma versão

O instalador público usa a base de motor MIT documentada em `integrations/sol/NOTICE.md` e não contém o payload usado apenas em testes privados. Antes de cada release, valide o motor no cliente Roblox da versão anunciada.

A integração de atualizações do aplicativo já consulta GitHub Releases e verifica assinaturas Tauri. Para ativá-la com um motor distribuível:

1. Gere uma chave com `cd apps/desktop && npx tauri signer generate -w ~/.tauri/exodus.key` e guarde a chave privada fora do repositório.
2. Configure `TAURI_SIGNING_PRIVATE_KEY` e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` como secrets no CI; compile o app com `EXODUS_UPDATER_PUBLIC_KEY` definido com o conteúdo de `.pub`.
3. Construa o NSIS com `tauri.release.conf.json`, publique o instalador `.exe`, seu `.sig` e `latest.json` na GitHub Release. O manifesto deve conter `version` e `platforms.windows-x86_64` com `url` e conteúdo literal de `signature`.
4. Instale em Windows e teste a atualização entre duas versões assinadas antes de disponibilizar o EXE.

Os dados locais ficam separados do aplicativo e não são removidos pelo atualizador.
