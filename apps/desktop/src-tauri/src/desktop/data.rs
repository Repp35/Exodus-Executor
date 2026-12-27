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
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::Manager;

/// Write in the destination directory and replace only after the data is complete.
pub fn write_atomic(path: &Path, data: &[u8]) -> Result<(), String> {
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let parent = path.parent().ok_or("Pasta inválida")?;
    std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    let name = path
        .file_name()
        .ok_or("Arquivo inválido")?
        .to_string_lossy();
    let temp = parent.join(format!(
        ".{name}.{}.{}.tmp",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    let result = (|| -> std::io::Result<()> {
        let mut file = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp)?;
        file.write_all(data)?;
        file.sync_all()?;
        drop(file);
        std::fs::rename(&temp, path)
    })();
    if let Err(error) = result {
        let _ = std::fs::remove_file(&temp);
        return Err(error.to_string());
    }
    Ok(())
}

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
    let path = std::path::absolute(&path).map_err(|err| err.to_string())?;
    let old = resolve_base_dir(&app)?;
    let old_options = old.join("options.json");
    let new_options = path.join("options.json");
    if old_options != new_options && old_options.is_file() && !new_options.exists() {
        let bytes = std::fs::read(&old_options).map_err(|err| err.to_string())?;
        write_atomic(&new_options, &bytes)?;
    }
    let old_executor = old.join("executor-options.json");
    let new_executor = path.join("executor-options.json");
    if old_executor != new_executor && old_executor.is_file() && !new_executor.exists() {
        let bytes = std::fs::read(&old_executor).map_err(|err| err.to_string())?;
        write_atomic(&new_executor, &bytes)?;
    }
    let override_path = base_override_path(&app)?;
    if let Some(parent) = override_path.parent() {
        std::fs::create_dir_all(parent).map_err(|err| err.to_string())?;
    }
    let text = serde_json::to_string(&serde_json::json!({ "path": path }))
        .map_err(|err| err.to_string())?;
    write_atomic(&override_path, text.as_bytes())?;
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
