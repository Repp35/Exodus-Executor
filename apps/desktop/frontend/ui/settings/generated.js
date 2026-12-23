window.ExodusUIManifest = {
  "description": "Manifesto da UI lib. Declara quais componentes a Config da UI tem e o que cada um faz. Tudo aqui é UI de verdade, controlado por API. Nada de executor: sem executar, sem attach, sem clientes, sem scripts, sem Output.",
  "name": "ExodusUi",
  "sections": [
    {
      "components": [
        {
          "type": "section",
          "title": "Tema",
          "components": [
            {
              "aliases": {
                "Exodus": "Ghost Inc"
              },
              "default": "Ghost Inc",
              "id": "theme",
              "title": "Tema",
              "type": "dropdown",
              "values": [
                "Ghost Inc",
                "Kawaii",
                "Escuro",
                "Claro",
                "Personalizado",
                "Sistema"
              ]
            },
            {
              "description": "Destaque de abas e ações",
              "id": "accentColor",
              "title": "Cor do tema",
              "type": "colorpicker"
            }
          ]
        },
        {
          "type": "section",
          "title": "Vidro",
          "components": [
            {
              "default": 70,
              "id": "opacity",
              "max": 85,
              "min": 45,
              "suffix": "%",
              "title": "Opacidade do vidro",
              "type": "slider"
            },
            {
              "id": "blurStrength",
              "title": "Intensidade do blur",
              "type": "slider",
              "default": 100,
              "min": 0,
              "max": 150,
              "suffix": "%",
              "step": 5
            }
          ]
        },
        {
          "type": "section",
          "title": "Animação",
          "components": [
            {
              "default": true,
              "id": "anims",
              "title": "Animações",
              "type": "toggle"
            },
            {
              "id": "animationSpeed",
              "title": "Velocidade das animações",
              "type": "slider",
              "default": 100,
              "min": 50,
              "max": 200,
              "suffix": "%",
              "step": 10
            }
          ]
        },
        {
          "type": "section",
          "title": "Escala",
          "components": [
            {
              "id": "uiScale",
              "title": "Escala da interface",
              "type": "slider",
              "default": 100,
              "min": 80,
              "max": 140,
              "suffix": "%",
              "step": 5
            }
          ]
        }
      ],
      "icon": "palette",
      "name": "Aparência"
    },
    {
      "name": "Notificações",
      "icon": "clock",
      "components": [
        {
          "type": "section",
          "title": "Toasts",
          "components": [
            {
              "id": "toastDuration",
              "title": "Duração dos toasts",
              "type": "slider",
              "default": 5,
              "min": 2,
              "max": 15,
              "suffix": "s",
              "step": 1
            }
          ]
        }
      ]
    },
    {
      "components": [
        {
          "type": "section",
          "title": "Perfis",
          "components": [
            {
              "config": false,
              "default": "default",
              "id": "cfgName",
              "title": "Nome da config",
              "type": "input"
            },
            {
              "components": [
                {
                  "action": "saveConfig",
                  "id": "saveConfig",
                  "title": "Salvar",
                  "type": "button"
                },
                {
                  "action": "loadConfig",
                  "id": "loadConfig",
                  "title": "Carregar",
                  "type": "button"
                },
                {
                  "action": "deleteConfig",
                  "id": "deleteConfig",
                  "title": "Apagar",
                  "type": "button"
                }
              ],
              "type": "row"
            },
            {
              "config": false,
              "default": "—",
              "id": "lastSave",
              "persist": false,
              "title": "Último save",
              "type": "readout"
            }
          ]
        },
        {
          "type": "section",
          "title": "Salvamento automático",
          "components": [
            {
              "default": true,
              "description": "Salvar as opções sozinhas a cada mudança, numa única config",
              "id": "autoSave",
              "title": "Auto save",
              "type": "toggle"
            },
            {
              "default": true,
              "description": "Carregar as opções salvas ao abrir",
              "id": "autoLoad",
              "title": "Auto load",
              "type": "toggle"
            }
          ]
        },
        {
          "type": "section",
          "title": "Manutenção",
          "components": [
            {
              "components": [
                {
                  "action": "resetDefaults",
                  "id": "resetDefaults",
                  "title": "Restaurar padrões",
                  "type": "button"
                },
                {
                  "action": "clearConfigs",
                  "id": "clearConfigs",
                  "title": "Limpar configs",
                  "type": "button"
                }
              ],
              "type": "row"
            }
          ]
        }
      ],
      "icon": "sliders-horizontal",
      "name": "Configuração"
    },
    {
      "components": [
        {
          "type": "section",
          "title": "Comportamento",
          "components": [
            {
              "description": "Na próxima abertura da interface",
              "id": "startMin",
              "title": "Iniciar minimizado",
              "type": "checkbox"
            },
            {
              "id": "restoreWindow",
              "title": "Restaurar tamanho e posição",
              "type": "toggle",
              "default": true,
              "description": "Lembrar a geometria da janela ao reabrir"
            }
          ]
        },
        {
          "type": "section",
          "title": "Navegação",
          "components": [
            {
              "action": "setNavLimit",
              "default": 8,
              "description": "Abas visíveis antes da rolagem",
              "id": "navLimit",
              "max": 12,
              "min": 1,
              "title": "Limite da nav",
              "type": "stepper"
            }
          ]
        },
        {
          "type": "section",
          "title": "Diagnóstico",
          "components": [
            {
              "description": "Registrar mudanças das opções no console local",
              "id": "debug",
              "title": "Modo debug",
              "type": "checkbox"
            },
            {
              "action": "restart",
              "id": "restart",
              "text": "Reiniciar",
              "title": "Reiniciar a interface",
              "type": "button"
            }
          ]
        }
      ],
      "icon": "monitor",
      "name": "Janela"
    }
  ],
  "version": "0.1.0",
  "window": {
    "animations": true,
    "glass": 70,
    "height": 520,
    "width": 840
  }
};
