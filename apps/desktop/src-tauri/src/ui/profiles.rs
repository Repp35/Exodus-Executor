use crate::desktop::data::resolve_base_dir;
use serde_json::Value;
use std::path::PathBuf;

fn configs_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    crate::desktop::data::checked_path(&resolve_base_dir(app)?, std::path::Path::new("configs"))
}

fn clean_name(name: &str) -> Result<String, String> {
    if name.chars().any(char::is_control) {
        return Err("Nome de config inválido".into());
    }
    let name = name.trim();
    if name.is_empty() {
        return Err("Dê um nome para a config".to_string());
    }
    let stem = name.split('.').next().unwrap_or("").to_ascii_lowercase();
    if stem == "session"
        || matches!(stem.as_str(), "con" | "prn" | "aux" | "nul")
        || ((stem.starts_with("com") || stem.starts_with("lpt"))
            && stem.len() == 4
            && stem
                .as_bytes()
                .get(3)
                .is_some_and(|c| (b'1'..=b'9').contains(c)))
        || name.ends_with('.')
        || name.len() > 100
        || name.chars().any(char::is_control)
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
    crate::desktop::data::checked_path(
        &configs_dir(app)?,
        std::path::Path::new(&format!("{name}.json")),
    )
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
    crate::desktop::data::write_atomic(&path, text.as_bytes())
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
    let dir = configs_dir(&app)?;
    let mut removed = clear_named_configs(&dir)?;
    let options = resolve_base_dir(&app)?.join("options.json");
    if options.is_file() && std::fs::remove_file(&options).is_ok() {
        removed += 1;
    }
    Ok(removed)
}

fn clear_named_configs(dir: &std::path::Path) -> Result<u32, String> {
    let mut removed = 0;
    if dir.is_dir() {
        for entry in std::fs::read_dir(&dir).map_err(|err| err.to_string())? {
            let path = entry.map_err(|err| err.to_string())?.path();
            if path
                .file_stem()
                .and_then(|stem| stem.to_str())
                .is_some_and(|stem| clean_name(stem).is_ok())
                && path.extension().is_some_and(|ext| ext == "json")
                && std::fs::remove_file(&path).is_ok()
            {
                removed += 1;
            }
        }
    }
    Ok(removed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn profiles_cannot_overwrite_the_workspace_or_windows_devices() {
        for name in [
            "session",
            "SESSION",
            "session.backup",
            "CON",
            "COM1",
            "a\n",
            "../escape",
            "foo.",
        ] {
            assert!(clean_name(name).is_err(), "{name}");
        }
        assert_eq!(clean_name("Meu perfil").unwrap(), "Meu perfil");
    }

    #[test]
    fn clearing_profiles_preserves_the_saved_script_index() {
        let dir = std::env::temp_dir().join(format!("exodus-profiles-{}", std::process::id()));
        std::fs::create_dir(&dir).unwrap();
        std::fs::write(dir.join("session.json"), br#"{"saved":[]}"#).unwrap();
        std::fs::write(dir.join("Meu perfil.json"), b"{}").unwrap();
        assert_eq!(clear_named_configs(&dir).unwrap(), 1);
        assert_eq!(
            std::fs::read(dir.join("session.json")).unwrap(),
            br#"{"saved":[]}"#
        );
        std::fs::remove_dir_all(dir).unwrap();
    }
}
