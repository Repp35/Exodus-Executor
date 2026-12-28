//! Dados editáveis do usuário, separados dos arquivos instalados do aplicativo.
//! A escolha da pasta fica na configuração do SO para sobreviver à troca de pasta.

use super::files::is_link;
pub use super::files::{checked_path, read_limited, write_atomic};
use serde_json::Value;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::Manager;

const CUSTOM_CSS: &str =
    "/* Personalize o Exodus aqui. Salve para ver a mudança no aplicativo. */\n";
const OWNER_FILE: &str = ".exodus-data";
const OWNER: &[u8] = b"com.ghostinc.exodus.data.v1";

fn owns_directory(path: &Path) -> bool {
    checked_path(path, Path::new(OWNER_FILE))
        .and_then(|marker| read_limited(&marker, OWNER.len() as u64))
        .is_ok_and(|bytes| bytes == OWNER)
}

fn ensure_layout(path: &Path) -> Result<(), String> {
    for name in ["configs", "scripts", "autoexec", "workspace", "assets"] {
        let directory = checked_path(path, Path::new(name))?;
        std::fs::create_dir_all(directory).map_err(|err| err.to_string())?;
    }
    let css = checked_path(path, Path::new("assets/custom.css"))?;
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
        let destination = checked_path(new, Path::new(&entry.file_name()))?;
        let metadata = std::fs::symlink_metadata(&source).map_err(|err| err.to_string())?;
        if is_link(&metadata) {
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
        let from = checked_path(old, Path::new(name))?;
        let to = checked_path(new, Path::new(name))?;
        if from.is_file() && !to.exists() {
            let bytes = std::fs::read(&from).map_err(|err| err.to_string())?;
            write_atomic(&to, &bytes)?;
        }
    }
    for name in ["scripts", "autoexec", "workspace", "assets", "configs"] {
        let directory = checked_path(old, Path::new(name))?;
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
                if !path.starts_with(parent) {
                    copy_user_data(parent, &path)?;
                }
            }
        }
        write_atomic(&migration, b"1")?;
    }
    ensure_layout(&path)?;
    if !owns_directory(&path) {
        write_atomic(&path.join(OWNER_FILE), OWNER)?;
    }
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
    let path = path.canonicalize().map_err(|err| err.to_string())?;
    let old = resolve_base_dir(&app)?
        .canonicalize()
        .map_err(|err| err.to_string())?;
    if old != path {
        if path.starts_with(&old) || old.starts_with(&path) {
            return Err("Escolha uma pasta separada da pasta de dados atual".into());
        }
        if !owns_directory(&path)
            && std::fs::read_dir(&path)
                .map_err(|err| err.to_string())?
                .next()
                .is_some()
        {
            return Err(
                "Escolha uma pasta vazia exclusiva do Exodus para proteger seus outros arquivos"
                    .into(),
            );
        }
        copy_user_data(&old, &path)?;
        write_atomic(&path.join(OWNER_FILE), OWNER)?;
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
    if !owns_directory(base) {
        return Err("Esta pasta antiga não tem identificação do Exodus. Mova os dados para uma pasta vazia nas Configurações antes de restaurar".into());
    }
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
    if current != local && owns_directory(&local) {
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reset_refuses_unowned_directories_and_limits_reads() {
        let root = std::env::temp_dir().join(format!("exodus-data-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        std::fs::create_dir(root.join("scripts")).unwrap();
        let file = root.join("scripts/important.txt");
        std::fs::write(&file, b"keep").unwrap();
        assert!(remove_user_entries(&root).is_err());
        assert_eq!(std::fs::read(&file).unwrap(), b"keep");
        assert!(read_limited(&file, 3).is_err());
        assert_eq!(read_limited(&file, 4).unwrap(), b"keep");
        assert!(checked_path(&root, Path::new("../escape")).is_err());
        write_atomic(&root.join(OWNER_FILE), OWNER).unwrap();
        remove_user_entries(&root).unwrap();
        assert!(!file.exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn links_cannot_redirect_a_script_write() {
        let root = std::env::temp_dir().join(format!("exodus-links-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        std::fs::create_dir(root.join("outside")).unwrap();
        std::os::unix::fs::symlink(root.join("outside"), root.join("scripts")).unwrap();
        assert!(checked_path(&root, Path::new("scripts/file.lua")).is_err());
        assert!(!root.join("outside/file.lua").exists());
        std::fs::remove_dir_all(root).unwrap();
    }
}
