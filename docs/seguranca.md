# Revisão de estrutura e segurança — 28/12/2026

## Estrutura

| Parte | Responsabilidade e fronteira de confiança |
| --- | --- |
| `apps/desktop/frontend/ui/` | Componentes, temas, perfis, janela e estado da interface. |
| `apps/desktop/frontend/app/` | Editor CodeMirror, biblioteca, importação/exportação, pesquisa ScriptBlox, output e preferências do executor. |
| `apps/desktop/frontend/desktop/` | Ponte da interface para janela e atalhos nativos. |
| `apps/desktop/src-tauri/src/desktop/` | Pasta de dados, arquivos, assets, janela e atualização assinada. |
| `apps/desktop/src-tauri/src/ui/` | Manifesto de opções e persistência dos perfis. |
| `apps/desktop/src-tauri/src/workspace/` | Sessão, scripts, autoexec e preferências; validações antes dos comandos nativos. |
| `workspace/engine/` dentro do código Rust | Descoberta de clientes e adaptadores Sol, Alpen e Velocity. Receber um script não comprova execução no jogo. |
| `integrations/sol/` | Worker Python, preparação e empacotamento do Sol no commit fixo `9e1aecf5c18beae203511a5ef4d743dc3116c761`. |
| `integrations/alpen/` e `integrations/injector/` | Integração privada de DLL e carregador C++; não entram na distribuição pública padrão. |
| `.github/workflows/` e `apps/desktop/scripts/` | Verificações, instalador NSIS, assinatura opcional, checksums e rascunho de release. |
| `screen/` | Capturas da interface, sem função de execução. |

O antigo `apps/bootstrapper/` foi removido. `Exodus.exe` agora é uma cópia byte a byte do instalador NSIS: abre o assistente, instala por usuário e deixa o aplicativo no menu Iniciar. WebView2 continua sendo instalado pelo NSIS quando necessário.

## Chrome, Defender e publicador

O relato disponível é de bloqueio no Chrome e alertas do Windows Defender. Não foi fornecido o nome da ameaça, hash ou binário bloqueado. Portanto, não está comprovado que a detecção seja um falso positivo, nem foi determinada sua causa exata.

O código contém comportamentos que merecem análise por produtos de segurança:

- Sol abre e modifica a memória de outro processo. O carregador privado usa `WriteProcessMemory` e `CreateRemoteThread`. Essas funções fazem parte da funcionalidade pretendida, mas também aparecem em software malicioso.
- O worker é empacotado com PyInstaller; contém um compilador `compile.exe` pré-compilado do projeto externo. Revisão de código próprio não atesta a segurança desse binário.
- O launcher anterior baixava um pacote denominado `.bin`, gravava um `.exe` temporário e iniciava instalação silenciosa. Essa camada foi eliminada; o instalador real agora é o download apresentado ao usuário.
- A assinatura do atualizador Tauri verifica a origem da atualização. Ela **não** é a assinatura Authenticode que identifica o publicador no Windows.

O pipeline agora aceita um certificado Authenticode legítimo, mas não inventa um publicador nem cria uma identidade confiável por conta própria. Sem configurar esse certificado, o pacote continua sem publicador Windows verificado. Mesmo com assinatura válida, não há garantia de que o Chrome ou o Defender aceitem um executor com injeção.

Não foram adicionadas exclusões de antivírus, desativação de proteções, ofuscação, arquivos com senha ou mecanismos para esconder a injeção.

## Falhas corrigidas

| Problema identificado | Correção |
| --- | --- |
| Limpeza de perfis removia `configs/session.json`, perdendo o índice da biblioteca. Um perfil chamado `session` também podia sobrescrevê-lo. | Nome interno reservado e limpeza limitada aos perfis de usuário; teste de preservação da sessão. |
| Preparação do Sol removia a definição de `oldParent`, ainda usada para carregar `init.luau`. | Definição preservada; preparação conferida contra o commit fixo. |
| Consulta de status construía o SDK com acesso à memória e busca de offsets. | Status consulta o PID e o estado já conhecido; SDK é inicializado para os comandos de conexão/execução. |
| Ponte HTTP local aceitava requisições de sites, Host arbitrário e corpos sem limite. | Bloqueio de `Origin`/Fetch Metadata, Host exato de loopback, limites de 2 MiB e timeout de leitura. Não substitui autenticação entre processos locais. |
| Caminhos Windows podiam usar aliases de dispositivos, alternate data streams ou links. | Validação adicional no bridge e nos arquivos nativos; rejeição de links/junctions nas rotas verificadas. |
| Manifesto de assets do motor podia indicar arquivos alheios para exclusão. | Limpeza limitada ao diretório de conteúdo identificado e ao formato de nomes gerados pelo motor. |
| Troca para uma pasta ancestral/descendente podia causar cópia recursiva; reset podia apagar pastas comuns de um destino compartilhado. | Pastas sobrepostas recusadas; novos destinos precisam estar vazios ou identificados como dados do Exodus. Reset recusa destinos antigos sem identificação. |
| Troca de pasta não sincronizava biblioteca aberta com o destino. | Dados pendentes gravados antes da troca; armazenamento fechado e interface recarregada após a mudança. |
| Sessões/scripts/CSS eram lidos integralmente antes de aplicar alguns limites. | Leituras limitadas e validação de todos os destinos antes da primeira gravação da biblioteca; gravações de sessão serializadas. |
| Cada aprovação de qualidade podia reconstruir e republicar a mesma versão automaticamente. | Release somente por tag ou execução manual, com testes, checksums e rascunho; versão publicada não é sobrescrita pelo fluxo. |

Acesso a arquivos, injeção, seleção de clientes, motores e Auto Execute foram preservados. A pasta padrão recebe `.exodus-data`; para restaurar dados de uma pasta personalizada antiga sem essa identificação, primeiro migre para uma pasta vazia nas Configurações. A recusa evita apagar arquivos cuja propriedade não está estabelecida.

## Verificação e limites

Passaram localmente: 31 testes JavaScript, o contrato do worker Python, quatro testes da ponte (HTTP, caminhos, links e manifesto), dois testes Rust de arquivos e dois de validação de comandos, geração da interface, verificação de JS/JSON/links, formatação Rust e preparação sintática do motor fixado.

O ambiente local é Linux, sem GLib/WebKitGTK para compilar todo o Tauri. O download do Chromium de teste também foi bloqueado pelo serviço de rede deste ambiente. A compilação completa, os testes nativos integrados, a interface e a instalação Windows são verificados no workflow Qualidade. Os resultados finais devem ser consultados no commit correspondente.

Não foi executado o programa em um cliente Roblox real, nem realizada uma varredura do instalador final pelo Defender ou uma nova avaliação do Chrome. Os scripts de comunidade podem usar recursos de rede, arquivos, clipboard e entrada do motor; não são uma sandbox. O bridge ainda não autentica programas da mesma conta. As checagens de caminhos reduzem escapes comuns, mas não constituem isolamento contra um processo local que altere o sistema de arquivos simultaneamente. Dependências Python de build ainda precisam de lock com hashes e o compilador externo precisa de proveniência/build de fonte verificável antes de uma certificação de distribuição.

## Referências e revisão de detecções

- [Google: bloqueios de downloads do Chrome](https://support.google.com/chrome/answer/6261569)
- [Microsoft: FAQ para desenvolvedores e contestação de detecções](https://learn.microsoft.com/en-us/defender-xdr/developer-faq)
- [Microsoft: reputação de arquivos e publicadores no SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)
- [Tauri: assinatura de código Windows](https://v2.tauri.app/distribute/sign/windows/)

Para contestar uma detecção, registre o nome completo da ameaça, versão, SHA-256 e origem do download; revise o arquivo final e envie-o ao fornecedor pelo processo oficial. A revisão de distribuição não foi enviada automaticamente a terceiros.
