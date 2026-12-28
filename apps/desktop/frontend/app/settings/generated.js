window.ExodusExecutorManifest = {
  "name": "ExodusExecutor",
  "version": "0.1.0",
  "sections": [
    {
      "name": "Editor",
      "icon": "code-xml",
      "components": [
        {
          "type": "section",
          "title": "Texto",
          "components": [
            {
              "id": "editorFontSize",
              "title": "Tamanho da fonte",
              "type": "slider",
              "default": 13,
              "min": 10,
              "max": 24,
              "suffix": "px",
              "step": 1
            },
            {
              "id": "wordWrap",
              "title": "Quebra de linha",
              "type": "toggle",
              "default": true,
              "description": "Ajustar linhas à largura do editor"
            }
          ]
        }
      ]
    },
    {
      "name": "Execução",
      "icon": "play",
      "components": [
        {
          "type": "section",
          "title": "Motor",
          "components": [
            {
              "id": "engineStatus",
              "type": "alert",
              "title": "Motor indisponível",
              "description": "As preferências serão usadas quando o motor estiver conectado.",
              "persist": false,
              "config": false
            }
          ]
        },
        {
          "type": "section",
          "title": "Automação",
          "components": [
            {
              "id": "autoExecute",
              "title": "Auto Execute",
              "type": "toggle",
              "default": false,
              "description": "Executa arquivos de autoexec ao conectar cada cliente"
            }
          ]
        },
        {
          "type": "section",
          "title": "Clientes",
          "components": [
            {
              "id": "autoReconnect",
              "title": "Reconexão automática",
              "type": "toggle",
              "default": true,
              "description": "Tenta conectar novamente quando a sessão cair"
            }
          ]
        }
      ]
    },
    {
      "name": "Atalhos",
      "icon": "keyboard",
      "components": [
        {
          "type": "section",
          "title": "Personalizáveis",
          "components": [
            {
              "id": "keyMin",
              "title": "Minimizar / restaurar",
              "description": "Atalho global da janela",
              "type": "keybind",
              "default": "F9"
            },
            {
              "id": "keyExec",
              "title": "Executar",
              "type": "keybind",
              "default": "F5"
            }
          ]
        },
        {
          "type": "section",
          "title": "Arquivos",
          "components": [
            {
              "id": "shortcut1",
              "title": "Novo script",
              "type": "display",
              "default": "Ctrl + N",
              "config": false,
              "persist": false
            },
            {
              "id": "shortcut2",
              "title": "Abrir arquivo",
              "type": "display",
              "default": "Ctrl + O",
              "config": false,
              "persist": false
            },
            {
              "id": "shortcut3",
              "title": "Salvar script",
              "type": "display",
              "default": "Ctrl + S",
              "config": false,
              "persist": false
            },
            {
              "id": "shortcut4",
              "title": "Salvar como arquivo",
              "type": "display",
              "default": "Ctrl + Shift + S",
              "config": false,
              "persist": false
            },
            {
              "id": "shortcut8",
              "title": "Renomear",
              "type": "display",
              "default": "F2",
              "config": false,
              "persist": false
            }
          ]
        },
        {
          "type": "section",
          "title": "Navegação",
          "components": [
            {
              "id": "shortcut5",
              "title": "Fechar aba",
              "type": "display",
              "default": "Ctrl + W",
              "config": false,
              "persist": false
            },
            {
              "id": "shortcut6",
              "title": "Próxima aba",
              "type": "display",
              "default": "Ctrl + Tab",
              "config": false,
              "persist": false
            },
            {
              "id": "shortcut7",
              "title": "Aba anterior",
              "type": "display",
              "default": "Ctrl + Shift + Tab",
              "config": false,
              "persist": false
            }
          ]
        },
        {
          "type": "section",
          "title": "Editor",
          "components": [
            {
              "id": "shortcut9",
              "title": "Buscar no código",
              "type": "display",
              "default": "Ctrl + F",
              "config": false,
              "persist": false
            },
            {
              "id": "shortcut10",
              "title": "Substituir texto",
              "type": "display",
              "default": "Ctrl + H",
              "config": false,
              "persist": false
            }
          ]
        },
        {
          "type": "section",
          "title": "Janela e modais",
          "components": [
            {
              "id": "shortcut0",
              "title": "Fechar programa",
              "type": "display",
              "default": "Alt + F4",
              "config": false,
              "persist": false
            },
            {
              "id": "shortcut11",
              "title": "Fechar modal / menu",
              "type": "display",
              "default": "Esc",
              "config": false,
              "persist": false
            }
          ]
        }
      ]
    },
    {
      "name": "Arquivos",
      "icon": "folder",
      "components": [
        {
          "type": "section",
          "title": "Armazenamento",
          "components": [
            {
              "config": false,
              "default": "",
              "description": "Scripts salvos, sessão, workspace e assets editáveis",
              "id": "baseFolder",
              "persist": false,
              "title": "Pasta de dados",
              "type": "input"
            },
            {
              "action": "chooseBaseDir",
              "id": "chooseBaseDir",
              "text": "Escolher pasta",
              "title": "Trocar pasta",
              "type": "button",
              "persist": false,
              "config": false
            }
          ]
        },
        {
          "type": "section",
          "title": "Zona de perigo",
          "components": [
            {
              "action": "resetExodus",
              "id": "resetExodus",
              "title": "Restaurar Exodus",
              "text": "Apagar todos os dados",
              "description": "Remove scripts, autoexec, workspace, imagens e todas as configurações",
              "type": "button",
              "persist": false,
              "config": false
            }
          ]
        }
      ]
    }
  ]
};
