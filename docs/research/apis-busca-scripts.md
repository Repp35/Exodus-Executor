# APIs para busca de scripts

Fontes com documentação pública consultadas em 27/12/2026:

| Fonte | Busca | Acesso e observações |
| --- | --- | --- |
| [ScriptBlox](https://docs.scriptblox.com/docs/scripts/search) | `GET https://scriptblox.com/api/script/search?q=...&max=20` | Resposta traz `result.scripts[].script`; suporta filtros `mode=free` e `patched=0`. Integrada na pesquisa local. |
| [RobloxScripts.com](https://docs.robloxscripts.com/api-docs) | `GET https://robloxscripts.com/api/v1/scripts?q=...&limit=20` | Sem chave, CORS aberto, cerca de 60 requisições/minuto por IP. Resposta `data[]` inclui `script`; pede atribuição. Boa segunda fonte para integração. |
| [HaxHell](https://haxhell.com/api-docs/search-scripts) | `GET https://haxhell.com/api/v1/search/scripts?q=...&limit=12` | Busca pública com filtros; o resultado da busca é um resumo, e o código é obtido pelo detalhe ou URL raw. |
| [Rscripts](https://rscripts.net/docs/api) | `GET https://api.rscripts.net/v1/search?q=...&index=scripts&limit=20&includeScript=true` | A documentação descreve `data.scripts[]`; API exige chave, com limite e eventual erro 401/429. Não embutir chave no frontend. |
| [rblxscripts.net](https://www.rblxscripts.net/api-docs) | `GET https://api.rblxscripts.net/v1/search?q=...&type=scripts` | Pesquisa pública; conteúdo completo requer escopo de chave ou endpoint raw. Exige crédito visível e respeito aos limites. |

[RBXScripts](https://rbxscripts.win/about) declara que seu catálogo é alimentado
pela API pública do RobloxScripts.com. Para a Exodus, consultar a origem evita
duplicar quase os mesmos resultados. A documentação do Delta menciona sites de
scripts, mas não identifica o serviço usado internamente pelo Script Explorer.

Os contratos publicados descrevem as APIs; funcionamento de CORS e respostas
reais ainda precisa ser verificado no WebView da versão de desenvolvimento.
