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
    recover_workspace(&base)?;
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
    let base = crate::desktop::data::resolve_base_dir(&app)?;
    recover_workspace(&base)?;
    let old = current_session(&base)?;
    apply_workspace(&base, &old, &state, false)
}

fn current_session(base: &Path) -> Result<Value, String> {
    let path = checked_path(base, Path::new("configs/session.json"))?;
    if !path.try_exists().map_err(|err| err.to_string())? {
        return Ok(serde_json::json!({"saved": []}));
    }
    serde_json::from_slice(&read_limited(&path, MAX_STATE_BYTES as u64)?)
        .map_err(|err| err.to_string())
}

fn journal_path(base: &Path) -> Result<PathBuf, String> {
    checked_path(base, Path::new("configs/session.pending"))
}

fn recover_workspace(base: &Path) -> Result<(), String> {
    let journal = journal_path(base)?;
    if !journal.try_exists().map_err(|err| err.to_string())? {
        return Ok(());
    }
    let bytes = read_limited(&journal, 2 * MAX_STATE_BYTES as u64 + 3)?;
    let (old, next): (Value, Value) =
        serde_json::from_slice(&bytes).map_err(|err| err.to_string())?;
    let current = current_session(base)?;
    if current != old && current != next {
        return Err("Sessão alterada durante a recuperação. Arquivos preservados.".into());
    }
    apply_workspace(base, &old, &next, true)
}

// A sessão é publicada por último. Repetir uma operação interrompida é idempotente.
fn apply_workspace(base: &Path, old: &Value, state: &Value, replay: bool) -> Result<(), String> {
    use crate::desktop::data::write_atomic;

    if !state["tabs"].is_array() {
        return Err("Abas inválidas".into());
    }
    let next = saved_items(state)?;
    let prior = saved_items(old)?;
    let bytes = serde_json::to_vec(state).map_err(|err| err.to_string())?;
    if bytes.len() > MAX_STATE_BYTES {
        return Err("Sessão excede o limite de 64 MiB".into());
    }
    let session = checked_path(base, Path::new("configs/session.json"))?;
    let journal = journal_path(base)?;
    let mut previous = HashMap::new();
    for (_, name, text) in &prior {
        script_path(base, name)?;
        previous.insert(name.to_lowercase(), text.as_bytes());
    }
    let mut retained = HashSet::new();
    let mut writes = Vec::new();
    let mut removals = Vec::new();
    for (_, name, text) in &next {
        let path = script_path(base, name)?;
        let key = name.to_lowercase();
        retained.insert(key.clone());
        if path.try_exists().map_err(|err| err.to_string())? {
            let disk = read_limited(&path, MAX_SCRIPT_BYTES)?;
            if disk == text.as_bytes() {
                continue;
            }
            if previous.get(&key).copied() != Some(disk.as_slice()) {
                return Err(format!("{name} já existe ou foi alterado fora do Exodus."));
            }
        }
        writes.push((path, text.as_bytes()));
    }
    for (_, name, text) in &prior {
        if retained.contains(&name.to_lowercase()) {
            continue;
        }
        let path = script_path(base, name)?;
        if path.try_exists().map_err(|err| err.to_string())? {
            if read_limited(&path, MAX_SCRIPT_BYTES)? != text.as_bytes() {
                return Err(format!(
                    "{name} foi alterado fora do Exodus. Arquivo preservado."
                ));
            }
            removals.push(path);
        }
    }
    if !replay && writes.is_empty() && removals.is_empty() {
        return write_atomic(&session, &bytes);
    }
    if !replay {
        let record = serde_json::to_vec(&(old, state)).map_err(|err| err.to_string())?;
        if record.len() > 2 * MAX_STATE_BYTES + 3 {
            return Err("Registro de recuperação grande demais".into());
        }
        write_atomic(&journal, &record)?;
    }
    for (path, data) in writes {
        write_atomic(&path, data)?;
    }
    for path in removals {
        std::fs::remove_file(path).map_err(|err| err.to_string())?;
    }
    write_atomic(&session, &bytes)?;
    std::fs::remove_file(journal).map_err(|err| err.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn resume_partial_save_without_overwriting_external_edits() {
        use crate::desktop::data::write_atomic;
        use serde_json::json;

        let root = std::env::temp_dir().join(format!("exodus-replay-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let old = json!({"tabs": [], "saved": [
            {"id": "1", "name": "a.lua", "text": "old"},
            {"id": "2", "name": "b.lua", "text": "old"}
        ]});
        let next = json!({"tabs": [], "saved": [
            {"id": "1", "name": "a.lua", "text": "new"},
            {"id": "3", "name": "c.lua", "text": "added"}
        ]});
        let initial = current_session(&root).unwrap();
        apply_workspace(&root, &initial, &old, false).unwrap();
        let journal = journal_path(&root).unwrap();
        let record = serde_json::to_vec(&(&old, &next)).unwrap();
        write_atomic(&journal, &record).unwrap();
        let a = root.join("scripts/a.lua");
        let b = root.join("scripts/b.lua");
        let c = root.join("scripts/c.lua");
        write_atomic(&a, b"new").unwrap();
        let witness = root.join("unchanged");
        std::fs::hard_link(&a, &witness).unwrap();
        write_atomic(&b, b"external").unwrap();
        assert!(recover_workspace(&root).is_err());
        assert_eq!(std::fs::read(&b).unwrap(), b"external");
        assert_eq!(current_session(&root).unwrap(), old);
        assert!(journal.exists());
        assert!(!c.exists());
        write_atomic(&b, b"old").unwrap();
        recover_workspace(&root).unwrap();
        assert_eq!(current_session(&root).unwrap(), next);
        assert_eq!(std::fs::read(&a).unwrap(), b"new");
        assert_eq!(std::fs::read(&c).unwrap(), b"added");
        assert!(!b.exists());
        assert!(!journal.exists());
        write_atomic(&journal, &record).unwrap();
        recover_workspace(&root).unwrap();
        assert!(!journal.exists());
        std::fs::write(witness, b"same file").unwrap();
        assert_eq!(std::fs::read(&a).unwrap(), b"same file");
        std::fs::remove_dir_all(root).unwrap();
    }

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
