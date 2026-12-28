//! Atualizações oficiais assinadas, verificadas antes de abrir o workspace.
use std::time::Duration;
use tauri_plugin_updater::UpdaterExt;

#[tauri::command]
pub async fn apply_available_update(app: tauri::AppHandle) -> Result<bool, String> {
    // Builds de desenvolvimento não recebem a chave de produção.
    if option_env!("EXODUS_UPDATER_PUBLIC_KEY")
        .filter(|key| !key.is_empty())
        .is_none()
    {
        return Ok(false);
    }
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|err| err.to_string())?;
    let Some(mut update) = updater.check().await.map_err(|err| err.to_string())? else {
        return Ok(false);
    };
    // O download completo precisa de prazo maior que a consulta da versão.
    update.timeout = Some(Duration::from_secs(300));
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|err| err.to_string())?;
    app.restart();
    Ok(true)
}
