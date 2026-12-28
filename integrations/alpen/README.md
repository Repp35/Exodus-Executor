# Integração privada

Para montar um pacote local com a DLL fornecida separadamente, execute no Windows:

```powershell
./integrations/alpen/build-private.ps1 -ZipPath C:\caminho\fonte.zip
```

Esse pacote não entra na release pública. Verifique os direitos de distribuição antes de compartilhar uma build privada. `EXODUS_ALPEN_MODULE_PATH` e `EXODUS_ENGINE=alpen` permitem selecionar a integração em desenvolvimento.
