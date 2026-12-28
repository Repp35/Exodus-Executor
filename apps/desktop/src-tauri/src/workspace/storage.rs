//! Sessão em JSON e scripts salvos como arquivos editáveis na pasta do usuário.
use crate::desktop::data::{checked_path, read_limited};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

static WRITE_LOCK: Mutex<()> = Mutex::new(());

const MAX_STATE_BYTES: usize = 64 * 1024 * 1024;
const MAX_SCRIPT_BYTES: u64 = 1024 * 1024;

fn script_path(base: &Path, name: &str) -> Result<PathBuf, String> {
    let stem = name.split('.').next().unwrap_or("").to_ascii_lowercase();
    let reserved = matches!(stem.as_str(), "con" | "prn" | "aux" | "nul")
        || ((stem.starts_with("com") || stem.starts_with("lpt"))
            && stem
                .as_bytes()
                .get(3)
                .is_some_and(|c| (b'1'..=b'9').contains(c))
            && stem.len() == 4);
    if reserved
        || name.is_empty()
        || name.len() > 180
        || (name.ends_with('.') || name.ends_with(' '))
        || name
            .chars()
            .any(|c| c.is_control() || "\\/:*?\"<>|".contains(c))
        || !matches!(
            std::path::Path::new(name)
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.to_ascii_lowercase())
                .as_deref(),
            Some("lua" | "luau" | "txt")
        )
    {
        return Err("Nome de script inválido".into());
    }
    checked_path(base, &Path::new("scripts").join(name))
}

fn saved_items(state: &Value) -> Result<Vec<(String, String, String)>, String> {
    let items = state["saved"]
        .as_array()
        .ok_or("Biblioteca de scripts inválida")?;
    let mut names = HashSet::new();
    let mut ids = HashSet::new();
    items
        .iter()
        .map(|item| {
            let id = item["id"]
                .as_str()
                .ok_or("ID de script inválido")?
                .to_string();
            let name = item["name"]
                .as_str()
                .ok_or("Nome de script inválido")?
                .to_string();
            let text = item["text"]
                .as_str()
                .ok_or("Conteúdo de script inválido")?
                .to_string();
            if id.is_empty()
                || !ids.insert(id.clone())
                || !names.insert(name.to_lowercase())
                || text.len() as u64 > MAX_SCRIPT_BYTES
            {
                return Err("Script duplicado ou grande demais".into());
            }
            Ok((id, name, text))
        })
        .collect()
}

#[tauri::command]
pub fn read_workspace(app: tauri::AppHandle) -> Result<Option<Value>, String> {
    let _guard = WRITE_LOCK.lock().map_err(|err| err.to_string())?;
    let base = crate::desktop::data::resolve_base_dir(&app)?;
    let path = checked_path(&base, Path::new("configs/session.json"))?;
    let legacy = checked_path(&base, Path::new("workspace/state.json"))?;
    let path = if path.is_file() { path } else { legacy };
    if !path.exists() {
        return Ok(None);
    }
    let mut state: Value = serde_json::from_slice(&read_limited(&path, MAX_STATE_BYTES as u64)?)
        .map_err(|err| err.to_string())?;
    for item in state["saved"]
        .as_array_mut()
        .ok_or("Biblioteca de scripts inválida")?
    {
        let name = item["name"].as_str().ok_or("Nome de script inválido")?;
        let path = script_path(&base, name)?;
        if let Ok(meta) = path.metadata() {
            if meta.len() > MAX_SCRIPT_BYTES {
                return Err(format!("Script grande demais: {name}"));
            }
            item["text"] = Value::String(
                String::from_utf8(read_limited(&path, MAX_SCRIPT_BYTES)?)
                    .map_err(|err| err.to_string())?,
            );
        }
    }
    Ok(Some(state))
}

#[tauri::command]
pub fn write_workspace(app: tauri::AppHandle, state: Value) -> Result<(), String> {
    let _guard = WRITE_LOCK.lock().map_err(|err| err.to_string())?;
    if !state["tabs"].is_array() {
        return Err("Abas inválidas".into());
    }
    let next = saved_items(&state)?;
    let bytes = serde_json::to_vec(&state).map_err(|err| err.to_string())?;
    if bytes.len() > MAX_STATE_BYTES {
        return Err("Sessão excede o limite de 64 MiB".into());
    }
    let base = crate::desktop::data::resolve_base_dir(&app)?;
    let session = checked_path(&base, Path::new("configs/session.json"))?;
    // Validate every target before performing the first write.
    for (_, name, _) in &next {
        script_path(&base, name)?;
    }
    let old: Value = if session.is_file() {
        serde_json::from_slice(&read_limited(&session, MAX_STATE_BYTES as u64)?)
            .map_err(|err| err.to_string())?
    } else {
        serde_json::json!({"saved": []})
    };
    let prior = saved_items(&old)?;
    let by_id: HashMap<_, _> = prior
        .iter()
        .map(|(id, name, text)| (id.as_str(), (name.as_str(), text.as_str())))
        .collect();
    let next_paths: HashSet<_> = next
        .iter()
        .map(|(_, name, _)| name.to_lowercase())
        .collect();
    // Nunca sobrescrever uma edição feita no disco após a última leitura da UI.
    for (id, name, text) in &prior {
        let path = script_path(&base, name)?;
        if path.is_file() {
            let disk = String::from_utf8(read_limited(&path, MAX_SCRIPT_BYTES)?)
                .map_err(|err| err.to_string())?;
            let submitted = next
                .iter()
                .find(|(next_id, _, _)| next_id == id)
                .map(|(_, _, t)| t.as_str());
            if disk != *text && submitted != Some(disk.as_str()) {
                return Err(format!("{name} foi alterado fora do Exodus. Reabra o aplicativo para carregar a edição."));
            }
        }
    }
    for (id, name, text) in &next {
        let path = script_path(&base, name)?;
        if path.is_file()
            && by_id
                .get(id.as_str())
                .is_none_or(|(old_name, _)| !old_name.eq_ignore_ascii_case(name))
        {
            let disk = String::from_utf8(read_limited(&path, MAX_SCRIPT_BYTES)?)
                .map_err(|err| err.to_string())?;
            if disk != *text
                && !prior
                    .iter()
                    .any(|(_, old_name, _)| old_name.eq_ignore_ascii_case(name))
            {
                return Err(format!("{name} já existe na pasta de scripts"));
            }
        }
    }
    for (_, name, text) in &next {
        crate::desktop::data::write_atomic(&script_path(&base, name)?, text.as_bytes())?;
    }
    crate::desktop::data::write_atomic(&session, &bytes)?;
    for (_, name, _) in &prior {
        if !next_paths.contains(&name.to_lowercase()) {
            let path = script_path(&base, name)?;
            if path.is_file() {
                std::fs::remove_file(path).map_err(|err| err.to_string())?;
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn script_names_remain_inside_the_scripts_directory() {
        let root = Path::new("data");
        assert!(script_path(root, "Meu Script.luau")
            .unwrap()
            .ends_with("scripts/Meu Script.luau"));
        for name in [
            "../escape.lua",
            "C:\\escape.lua",
            "CON.txt",
            "script.exe",
            "script.lua.",
        ] {
            assert!(script_path(root, name).is_err(), "{name}");
        }
    }
}
