//! Pasta do executor e configs com nome.
//!
//! A pasta base do Exodus Executor é, por padrão, a pasta onde o exe
//! dele está. Nela ficam os arquivos da UI (por enquanto): `options.json`
//! (o auto save — uma única config que se atualiza a cada mudança) e
//! `configs/` (as configs com nome, salvas/carregadas/apagadas pela UI).
//! O workspace e os assets vão morar na mesma pasta depois.
//!
//! A pasta pode ser trocada pela UI; a escolha fica guardada fora da
//! pasta base (na pasta de config do SO), para sobreviver à troca.

use serde_json::Value;
use std::path::PathBuf;
use tauri::Manager;

/// A pasta base resolvida: escolha salva > pasta do exe > config do SO.
pub fn resolve_base_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if let Ok(dir) = app.path().app_config_dir() {
        let file = dir.join("base-dir.json");
        if let Ok(text) = std::fs::read_to_string(&file) {
            if let Ok(saved) = serde_json::from_str::<Value>(&text) {
                if let Some(path) = saved["path"].as_str() {
                    let path = PathBuf::from(path);
                    if path.is_dir() {
                        return Ok(path);
                    }
                }
            }
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            return Ok(parent.to_path_buf());
        }
    }
    app.path().app_config_dir().map_err(|err| err.to_string())
}

fn base_override_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join("base-dir.json"))
        .map_err(|err| err.to_string())
}

/// A pasta base atual.
#[tauri::command]
pub fn get_base_dir(app: tauri::AppHandle) -> Result<String, String> {
    Ok(resolve_base_dir(&app)?.to_string_lossy().into_owned())
}

/// Troca a pasta base. Cria a pasta se não existir e leva o `options.json`
/// junto quando a pasta nova ainda não tem um.
#[tauri::command]
pub fn set_base_dir(app: tauri::AppHandle, path: String) -> Result<String, String> {
    let path = PathBuf::from(path.trim());
    if path.as_os_str().is_empty() {
        return Err("Informe uma pasta".to_string());
    }
    std::fs::create_dir_all(&path).map_err(|err| err.to_string())?;
    if !path.is_dir() {
        return Err("Não foi possível usar essa pasta".to_string());
    }
    let old = resolve_base_dir(&app)?;
    let old_options = old.join("options.json");
    let new_options = path.join("options.json");
    if old_options != new_options && old_options.is_file() && !new_options.exists() {
        if let Ok(text) = std::fs::read_to_string(&old_options) {
            let _ = std::fs::write(&new_options, text);
        }
    }
    let old_executor = old.join("executor-options.json");
    let new_executor = path.join("executor-options.json");
    if old_executor != new_executor && old_executor.is_file() && !new_executor.exists() {
        std::fs::copy(old_executor, new_executor).map_err(|err| err.to_string())?;
    }
    let override_path = base_override_path(&app)?;
    if let Some(parent) = override_path.parent() {
        std::fs::create_dir_all(parent).map_err(|err| err.to_string())?;
    }
    let text = serde_json::to_string(&serde_json::json!({ "path": path }))
        .map_err(|err| err.to_string())?;
    std::fs::write(&override_path, text).map_err(|err| err.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

/// Abre o seletor de pasta do SO. Devolve null quando cancelado.
#[tauri::command]
pub async fn pick_base_dir(window: tauri::WebviewWindow) -> Result<Option<String>, String> {
    let picked = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .set_title("Escolher a pasta do executor")
        .pick_folder()
        .await;
    Ok(picked.map(|folder| folder.path().to_string_lossy().into_owned()))
}

