use serde_json::Value;
use std::path::PathBuf;
use crate::desktop::data::resolve_base_dir;

fn configs_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(resolve_base_dir(app)?.join("configs"))
}

fn clean_name(name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("Dê um nome para a config".to_string());
    }
    if name.len() > 100
        || name
            .chars()
            .any(|c| matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        || name == "."
        || name == ".."
    {
        return Err(format!("Nome de config inválido `{name}`"));
    }
    Ok(name.to_string())
}

fn config_path(app: &tauri::AppHandle, name: &str) -> Result<PathBuf, String> {
    let name = clean_name(name)?;
    Ok(configs_dir(app)?.join(format!("{name}.json")))
}

/// Salva uma config com nome (arquivo em configs/).
#[tauri::command]
pub fn save_named_config(app: tauri::AppHandle, name: String, values: Value) -> Result<(), String> {
    let path = config_path(&app, &name)?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|err| err.to_string())?;
    }
    let text = serde_json::to_string_pretty(&serde_json::json!({
        "time": std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0),
        "values": values,
    }))
    .map_err(|err| err.to_string())?;
    std::fs::write(&path, text).map_err(|err| err.to_string())
}

/// Carrega uma config com nome. Erro quando não existe.
#[tauri::command]
pub fn load_named_config(app: tauri::AppHandle, name: String) -> Result<Value, String> {
    let path = config_path(&app, &name)?;
    let text = std::fs::read_to_string(&path).map_err(|_| "Config não encontrada".to_string())?;
    serde_json::from_str(&text).map_err(|err| err.to_string())
}

/// Apaga uma config com nome. Erro quando não existe.
#[tauri::command]
pub fn delete_named_config(app: tauri::AppHandle, name: String) -> Result<(), String> {
    let path = config_path(&app, &name)?;
    std::fs::remove_file(&path).map_err(|_| "Config não encontrada".to_string())
}

/// Limpa as configs: apaga todas as configs com nome e o auto save
/// (`options.json`). Devolve quantos arquivos foram apagados. As opções
/// abertas continuam como estão.
#[tauri::command]
pub fn clear_configs(app: tauri::AppHandle) -> Result<u32, String> {
    let mut removed = 0u32;
    let dir = configs_dir(&app)?;
    if dir.is_dir() {
        for entry in std::fs::read_dir(&dir).map_err(|err| err.to_string())? {
            let path = entry.map_err(|err| err.to_string())?.path();
            if path.extension().is_some_and(|ext| ext == "json")
                && std::fs::remove_file(&path).is_ok()
            {
                removed += 1;
            }
        }
    }
    let options = resolve_base_dir(&app)?.join("options.json");
    if options.is_file() && std::fs::remove_file(&options).is_ok() {
        removed += 1;
    }
    Ok(removed)
}
