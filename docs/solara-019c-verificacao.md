# Solara 0.1.9c: contrato observado e critérios de validação local

Alvo histórico: análise estática de 21/12/2026, `SolaraV3.dll` x64 com SHA-256
`d85fc4db42f22a968821bab9c9a88e8cb4008b2f916e9dff78369f2b62a6d59f`.
O manifest fornecido declara `supportedClient: version-c1f9d027352b4852`.
O binário `upload/SolaraV3.dll` foi recebido e seu SHA-256 bate exatamente com
o manifest. `objdump -p` confirma exportações `Start` e `SetEventSink`. Isto
não demonstra que o Exodus já executa scripts nessa versão.

| Ponto | Evidência para 0.1.9c | Estado |
| --- | --- | --- |
| Exportações | DLL recebida exporta `Start` e `SetEventSink`. | Verificado diretamente com `objdump -p`; ABI inferida do host histórico. |
| Inicialização | Relatórios: `Start(guid)` inicia o servidor local e devolve uma porta; `2` e `-1` são erros. | O pseudocódigo de `Start` foi tipado como `void` pelo Ghidra. Confirmar ABI no host da mesma build. |
| Transporte | Pseudocódigo de `FUN_18021cbf0`: bind em `127.0.0.1` e rotas `/`, `/state`, `/execute_script`, `/request`, `/client_manager`. | Rotas e endereço confirmados estaticamente. |
| Autenticação | Relatório do host descreve GUID por sessão; decompilado da geração WPF usa header `GUID`. | Nome/formato exato do header no host Rust e nas lambdas da DLL 0.1.9c ainda não comprovados. |
| Listagem | Geração WPF envia `{"request":"scan_clients"}` para `/client_manager`. | Formato da resposta e estados da build 0.1.9c ainda não comprovados. |
| Execução | Geração WPF envia `{"script": ..., "client_id": ...}` para `/execute_script`; relatório do host Rust confirma a rota. | JSON da build 0.1.9c e significado da resposta ainda não comprovados. |
| Motor | `FUN_1801da020.c` recupera só 267 bytes de uma região de ~26 KB. | Não é suficiente para reconstruir ou validar a execução do lado Roblox. |

O EXE recebido (`0bcffa59…`) difere do EXE no manifest (`99ee952e…`).
Ele pode usar o mesmo contrato, e continua útil como referência prática de
`Start`, GUID e rotas HTTP. A diferença de hash não prova incompatibilidade;
os formatos de attach e da resposta de clientes precisam de validação própria.

## Condições para avançar

1. Usar a DLL identificada pelo manifest e comparar o host recebido com seu
   contrato; obter o EXE do hash do manifest apenas se os formatos divergirem.
2. Recuperar os corpos dos handlers `/execute_script` e `/client_manager`, ou
   obter traços de requisição/resposta produzidos pela build histórica, para
   confirmar JSON, GUID, estados e códigos de erro.
3. Usar os traços confirmados para orientar testes do driver próprio da Exodus
   Executor, sem baixar, empacotar ou carregar binários de terceiros no produto.
4. Compilar o aplicativo Windows e testar com a DLL histórica em ambiente
   isolado. Só então testar execução no cliente Roblox correspondente.

Fontes locais desta análise: `upload/manifest.getsolara.dev.json`,
`upload/RELATORIO.md`, `upload/RELATORIO (1).md`, `upload/RELATORIO (2).md`,
`upload/RELATORIO (3).md`, `upload/FUN_180ba9810.c`,
`upload/FUN_18021cbf0.c` e `upload/FUN_1801da020.c` no workspace da conversa.
