# Publicação

Atualize a versão em `apps/desktop/package.json`, `apps/desktop/package-lock.json`, `apps/desktop/src-tauri/Cargo.toml`, `apps/desktop/src-tauri/Cargo.lock`, `apps/desktop/src-tauri/tauri.conf.json` e no fallback de `frontend/app/main.js`.

No GitHub, mantenha `TAURI_SIGNING_PRIVATE_KEY` em Secrets e o conteúdo integral da chave pública em `EXODUS_UPDATER_PUBLIC_KEY` em Variables. A chave pública deve coincidir com `apps/desktop/src-tauri/tauri.release.conf.json`. Isso assina as atualizações, não a identidade do publicador Windows.

Para Authenticode, o fluxo opcional usa `WINDOWS_CERTIFICATE` (PFX em Base64 sem cabeçalho) e `WINDOWS_CERTIFICATE_PASSWORD` em Secrets. `WINDOWS_TIMESTAMP_URL` em Variables pode informar o servidor de timestamp da autoridade certificadora. O PFX é importado no runner Windows e sua cópia temporária é removida. O Tauri assina o executável e o instalador quando há certificado. Sem certificado, o fluxo avisa que a build não tem publicador verificado; não há promessa de ausência de alertas.

Um push na `main` executa **Qualidade**, que testa e disponibiliza o instalador em um artifact de CI. Uma tag `v<versão>` ou execução manual de **Release Windows** prepara um rascunho. Uma versão já publicada deve permanecer imutável. O fluxo valida a ancestralidade na main e a igualdade das chaves públicas antes de construir.

`Exodus.exe` é o instalador NSIS convencional, com assistente visível. O arquivo é copiado sem alterar seus bytes ou assinatura. `SHA256SUMS.txt` registra seu hash; `latest.json` aponta para esse mesmo instalador e conserva a assinatura do atualizador. Não há launcher que baixe outro executável ou pacote `.bin` intermediário.

Antes de publicar o rascunho, valide o instalador final em Windows, assinatura, Defender e compatibilidade com o cliente. A injeção pode continuar sendo detectada; consulte [a revisão de segurança](seguranca.md). A publicação pública exige uma ação explícita no GitHub e não acontece automaticamente ao aprovar a qualidade.
