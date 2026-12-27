# Avaliação das referências e do Velocity

Avaliação documental feita em 27/12/2026. Nenhum binário das referências foi
baixado, executado ou incorporado. As conclusões abaixo descrevem o material
publicado pelos autores; não equivalem a uma auditoria independente dos binários.

| Referência | O que contém | Consequência para o Exodus |
| --- | --- | --- |
| [lfdyn/RobloxExecutor](https://github.com/lfdyn/RobloxExecutor/tree/main) | Projeto C++/Visual Studio, componentes internos e dependências específicas de versões | Não é um SDK plugável de Tauri. O README reconhece dependência extensa de offsets. |
| [Executors-Decompiled / Velocity](https://github.com/Aditya-lua/Executors-Decompiled/tree/main/PC/Velocity) | Reconstrução de cliente WPF/.NET 10, wrapper VelocityApi e relatórios de componentes nativos | O próprio projeto informa que não é o código original e omite dependências executáveis necessárias. |
| [velocity-reverse-eng](https://github.com/ujjal-saha/velocity-reverse-eng/tree/main) | Relatórios sobre Velocity Lite 1.7.3/1.7.4, cliente .NET e componentes nativos | Descreve um conjunto de componentes por versão, com licenciamento e atualizador próprios; não fornece um contrato estável de integração para o Exodus. |

## A API pode ser usada diretamente?

O nome `VelocityApi` se refere a uma biblioteca gerenciada .NET, não a um endpoint
HTTP de execução. O backend atual é Rust/Tauri. Colocar essa DLL ao lado do
aplicativo não torna os comandos `engine_*` funcionais: a biblioteca documentada
depende de outros componentes e do ambiente Windows. As referências consultadas
não estabelecem suporte oficial a uma integração externa, uma distribuição
completa e autorizada do SDK, nem compatibilidade com o cliente atual.

Os dois relatórios analisam amostras diferentes. Por exemplo, atribuem papéis
diferentes ao componente chamado `Decompiler.exe`. Não se deve misturar
conclusões, arquivos ou versões entre essas análises.

Ambos os relatórios do Velocity apontam ausência de verificação de autenticidade
ou integridade nos downloads do atualizador analisado. Essa observação é dos
autores e não foi reproduzida aqui. Ela impede tratar o fluxo descrito como uma
dependência de distribuição já validada.

A [licença do lfdyn/RobloxExecutor](https://github.com/lfdyn/RobloxExecutor/blob/main/LICENSE)
restringe o uso a fins pessoais, privados e educacionais e contém restrições de
distribuição e integração comercial. O acervo decompilado também ressalta que os
direitos do software original pertencem aos respectivos titulares. Disponibilidade
pública não estabelece permissão para incorporar esses materiais ao Exodus.

## Decisão nesta revisão

Manter as referências como documentação de contexto. Nenhum provedor Velocity
foi conectado. A interface continua usando apenas o contrato próprio
[documentado aqui](desenvolvimento.md), com confirmação explícita de recebimento,
validação de entrada e estado indisponível enquanto não houver implementação.

Para reavaliar uma integração de produto, faltam documentação oficial do SDK,
licença de integração/distribuição, artefatos autenticados e versionados, matriz
de suporte e testes Windows reproduzíveis. Esta revisão não implementa mecanismos
de injeção, contorno de proteções ou de licenciamento.
