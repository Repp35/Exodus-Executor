# Dados locais

O campo **Pasta de dados** em Configurações mostra o caminho atual e permite escolhê-lo. Por padrão, o app usa a pasta de dados locais do sistema. Ela permanece entre instalações e atualizações.

| Local | Conteúdo |
| --- | --- |
| `scripts/` | Um arquivo `.luau`, `.lua` ou `.txt` por script salvo na biblioteca. Edite o arquivo e reabra o app para carregar as alterações. |
| `autoexec/` | Scripts `.lua`, `.luau` e `.txt` enviados uma vez para cada cliente quando Auto Execute estiver ligado e houver conexão confirmada. |
| `workspace/` | Área reservada para arquivos criados por scripts. O motor atual ainda não redireciona as funções de arquivo dos scripts para esta pasta. |
| `configs/session.json` | Abas abertas, rascunhos, ordem e metadados da biblioteca; uma cópia do texto permite recuperar scripts. |
| `configs/*.json` | Configurações com nome. |
| `assets/custom.css` | Estilo extra, recarregado enquanto o app está aberto. |
| `assets/wallpaper.webp`, `.png` ou `.jpg` | Papel de parede opcional, recarregado enquanto o app está aberto (prioridade nessa ordem). |
| `options.json`, `executor-options.json` | Preferências. |

Ao trocar a pasta de dados, o Exodus copia os dados existentes para o destino sem substituir arquivos que já estão lá. As atualizações do aplicativo não apagam essa pasta. Scripts salvos pelo diálogo **Salvar como arquivo** podem ser exportados separadamente.
