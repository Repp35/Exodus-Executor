use serde_json::{json, Value};

#[cfg(windows)]
mod clients;

#[tauri::command]
pub fn engine_status() -> Result<Value, String> {
    Ok(json!({
        "state": "unavailable",
        "engine": "Exodus Executor",
        "error": "O motor nativo da Exodus Executor ainda está em desenvolvimento",
        "installedCandidates": installed_versions(),
    }))
}

#[tauri::command]
pub fn engine_clients() -> Result<Vec<Value>, String> {
    #[cfg(windows)]
    return clients::discover();
    #[cfg(not(windows))]
    Ok(Vec::new())
}

#[tauri::command]
pub fn engine_execute(source: String, client_ids: Vec<String>) -> Result<(), String> {
    if source.trim().is_empty() || client_ids.is_empty() {
        return Err("Selecione um cliente e um script não vazio".into());
    }
    Err("O motor nativo da Exodus Executor ainda não está disponível".into())
}

// Diagnostic only: a folder may not be the version of a running process.
#[cfg(windows)]
fn installed_versions() -> Vec<String> {
    let Some(base) = std::env::var_os("LOCALAPPDATA") else { return Vec::new() };
    let Ok(entries) = std::fs::read_dir(std::path::PathBuf::from(base).join("Roblox/Versions"))
    else { return Vec::new() };
    let mut versions: Vec<String> = entries.filter_map(Result::ok).filter_map(|entry| {
        let name = entry.file_name().to_string_lossy().into_owned();
        (name.starts_with("version-") && entry.path().join("RobloxPlayerBeta.exe").is_file())
            .then_some(name)
    }).collect();
    versions.sort();
    versions
}

#[cfg(not(windows))]
fn installed_versions() -> Vec<String> { Vec::new() }
