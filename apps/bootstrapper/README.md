# Exodus.exe

O arquivo distribuído ao usuário contém o instalador NSIS e abre o aplicativo
sem telas de instalação. Na primeira execução, ou se os arquivos instalados
faltarem, extrai o instalador temporariamente, executa `/S` e abre o Exodus.
O instalador inclui o motor; as atualizações futuras são baixadas e aplicadas
pelo aplicativo instalado, por meio do updater assinado do Tauri.

O bootstrapper não copia o `sol_worker.exe` por conta própria e nunca toca na
pasta de dados do usuário. O instalador inclui o WebView2 para computadores
que não o tenham, sem download adicional na primeira abertura. Isso aumenta
o tamanho do executável. O build Windows gera `Exodus.exe` após criar o
instalador com `integrations/sol/build.ps1`.
