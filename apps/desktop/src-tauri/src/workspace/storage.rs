//! Workspace persistido em JSON na pasta editável do usuário.
use serde_json::Value;
use tauri::Manager;

const MAX_WORKSPACE_BYTES: usize = 64 * 1024 * 1024;

#[tauri::command]
pub fn read_workspace(app: tauri::AppHandle) -> Result<Option<Value>, String> {
    let path = crate::desktop::data::resolve_base_dir(&app)?.join("workspace/state.json");
    if !path.exists() {
        return Ok(None);
    }
    let file = std::fs::File::open(path).map_err(|err| err.to_string())?;
    if file.metadata().map_err(|err| err.to_string())?.len() > MAX_WORKSPACE_BYTES as u64 {
        return Err("Workspace excede o limite de 64 MiB".into());
    }
    let state: Value = serde_json::from_reader(file).map_err(|err| err.to_string())?;
    Ok(Some(state))
}

#[tauri::command]
pub fn write_workspace(app: tauri::AppHandle, state: Value) -> Result<(), String> {
    if !state["tabs"].is_array() || !state["saved"].is_array() {
        return Err("Workspace inválido".into());
    }
    let bytes = serde_json::to_vec(&state).map_err(|err| err.to_string())?;
    if bytes.len() > MAX_WORKSPACE_BYTES {
        return Err("Workspace excede o limite de 64 MiB".into());
    }
    let path = crate::desktop::data::resolve_base_dir(&app)?.join("workspace/state.json");
    crate::desktop::data::write_atomic(&path, &bytes)
}
