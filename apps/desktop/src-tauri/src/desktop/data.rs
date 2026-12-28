//! Dados editáveis do usuário, separados dos arquivos instalados do aplicativo.
//! A escolha da pasta fica na configuração do SO para sobreviver à troca de pasta.

use serde_json::Value;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::Manager;

const CUSTOM_CSS: &str =
    "/* Personalize o Exodus aqui. Salve para ver a mudança no aplicativo. */\n";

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

fn ensure_layout(path: &Path) -> Result<(), String> {
    for name in ["configs", "scripts", "autoexec", "workspace", "assets"] {
        std::fs::create_dir_all(path.join(name)).map_err(|err| err.to_string())?;
    }
    let css = path.join("assets/custom.css");
    if !css.exists() {
        match std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(css)
        {
            Ok(mut file) => file
                .write_all(CUSTOM_CSS.as_bytes())
                .map_err(|err| err.to_string())?,
            Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => {}
            Err(err) => return Err(err.to_string()),
        }
    }
    Ok(())
}

fn copy_directory(old: &Path, new: &Path) -> Result<(), String> {
    for entry in std::fs::read_dir(old).map_err(|err| err.to_string())? {
        let entry = entry.map_err(|err| err.to_string())?;
        let source = entry.path();
        let destination = new.join(entry.file_name());
        let metadata = std::fs::symlink_metadata(&source).map_err(|err| err.to_string())?;
        if metadata.file_type().is_symlink() {
            continue;
        }
        if metadata.is_dir() {
            std::fs::create_dir_all(&destination).map_err(|err| err.to_string())?;
            copy_directory(&source, &destination)?;
        } else if metadata.is_file() && !destination.exists() {
            write_atomic(
                &destination,
                &std::fs::read(source).map_err(|err| err.to_string())?,
            )?;
        }
    }
    Ok(())
}

fn copy_user_data(old: &Path, new: &Path) -> Result<(), String> {
    for name in ["options.json", "executor-options.json"] {
        let from = old.join(name);
        let to = new.join(name);
        if from.is_file() && !to.exists() {
            let bytes = std::fs::read(&from).map_err(|err| err.to_string())?;
            write_atomic(&to, &bytes)?;
        }
    }
    for name in ["scripts", "autoexec", "workspace", "assets", "configs"] {
        let directory = old.join(name);
        if !directory.is_dir() {
            continue;
        }
        // Subpastas de workspace criadas por scripts também sobrevivem à troca de pasta.
        copy_directory(&directory, &new.join(name))?;
    }
    Ok(())
}

/// A pasta base resolvida: escolha salva > pasta local de dados do aplicativo.
pub fn resolve_base_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if let Ok(dir) = app.path().app_config_dir() {
        let file = dir.join("base-dir.json");
        if let Ok(text) = std::fs::read_to_string(&file) {
            if let Ok(saved) = serde_json::from_str::<Value>(&text) {
                if let Some(path) = saved["path"].as_str() {
                    let path = PathBuf::from(path);
                    if path.is_dir() {
                        ensure_layout(&path)?;
                        return Ok(path);
                    }
                }
            }
        }
    }
    let path = app
        .path()
        .app_local_data_dir()
        .map_err(|err| err.to_string())?;
    std::fs::create_dir_all(&path).map_err(|err| err.to_string())?;
    let migration = path.join(".legacy-migrated");
    if !migration.exists() {
        if let Ok(exe) = std::env::current_exe() {
            if let Some(parent) = exe.parent().filter(|parent| *parent != path.as_path()) {
                copy_user_data(parent, &path)?;
            }
        }
        write_atomic(&migration, b"1")?;
    }
    ensure_layout(&path)?;
    Ok(path)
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

/// Troca a pasta base, copiando os dados existentes sem substituir arquivos do destino.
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
    if old != path {
        copy_user_data(&old, &path)?;
    }
    ensure_layout(&path)?;
    let override_path = base_override_path(&app)?;
    if let Some(parent) = override_path.parent() {
        std::fs::create_dir_all(parent).map_err(|err| err.to_string())?;
    }
    let text = serde_json::to_string(&serde_json::json!({ "path": path }))
        .map_err(|err| err.to_string())?;
    app.asset_protocol_scope()
        .allow_directory(path.join("assets"), true)
        .map_err(|err| err.to_string())?;
    write_atomic(&override_path, text.as_bytes())?;
    std::env::set_var("EXODUS_DATA_DIR", &path);
    #[cfg(windows)]
    crate::workspace::engine::restart_sol_worker();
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

fn remove_user_entries(base: &Path) -> Result<(), String> {
    for name in ["configs", "scripts", "autoexec", "workspace", "assets"] {
        let path = base.join(name);
        match std::fs::symlink_metadata(&path) {
            Ok(meta) if meta.file_type().is_symlink() => {
                if path.is_dir() {
                    std::fs::remove_dir(&path).map_err(|err| err.to_string())?;
                } else {
                    std::fs::remove_file(&path).map_err(|err| err.to_string())?;
                }
            }
            Ok(meta) if meta.is_dir() => {
                std::fs::remove_dir_all(&path).map_err(|err| err.to_string())?
            }
            Ok(_) => std::fs::remove_file(&path).map_err(|err| err.to_string())?,
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => {}
            Err(err) => return Err(err.to_string()),
        }
    }
    for name in ["options.json", "executor-options.json"] {
        let path = base.join(name);
        if path.exists() {
            std::fs::remove_file(&path).map_err(|err| err.to_string())?;
        }
    }
    Ok(())
}

/// Apaga apenas dados pertencentes ao Exodus, inclusive da pasta anterior.
/// A pasta escolhida pelo usuário e quaisquer arquivos alheios permanecem.
#[tauri::command]
pub fn reset_exodus(app: tauri::AppHandle, window: tauri::WebviewWindow) -> Result<(), String> {
    let current = resolve_base_dir(&app)?;
    let local = app
        .path()
        .app_local_data_dir()
        .map_err(|err| err.to_string())?;
    remove_user_entries(&current)?;
    if current != local {
        remove_user_entries(&local)?;
    }
    let override_path = base_override_path(&app)?;
    if override_path.exists() {
        std::fs::remove_file(&override_path).map_err(|err| err.to_string())?;
    }
    // Evita que uma instalação antiga ao lado do executável seja importada de novo.
    std::fs::create_dir_all(&local).map_err(|err| err.to_string())?;
    write_atomic(&local.join(".legacy-migrated"), b"1")?;
    ensure_layout(&local)?;
    // Um registro vazio impede que backups antigos do navegador sejam importados
    // caso a limpeza do IndexedDB falhe após o reset nativo.
    write_atomic(
        &local.join("configs/session.json"),
        br#"{"tabs":[],"saved":[],"active":null}"#,
    )?;
    app.asset_protocol_scope()
        .allow_directory(local.join("assets"), true)
        .map_err(|err| err.to_string())?;
    std::env::set_var("EXODUS_DATA_DIR", &local);
    window.unmaximize().map_err(|err| err.to_string())?;
    window
        .set_size(tauri::LogicalSize::new(840.0, 520.0))
        .map_err(|err| err.to_string())?;
    window.center().map_err(|err| err.to_string())?;
    #[cfg(windows)]
    crate::workspace::engine::restart_sol_worker();
    Ok(())
}
