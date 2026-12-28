//! Envia arquivos da pasta autoexec uma vez por cliente conectado.
#[cfg(windows)]
use std::path::Path;

#[cfg(windows)]
fn scripts(directory: &Path) -> Result<Vec<(String, String)>, String> {
    let mut files = Vec::new();
    for entry in std::fs::read_dir(directory).map_err(|err| err.to_string())? {
        let entry = entry.map_err(|err| err.to_string())?;
        let metadata = std::fs::symlink_metadata(entry.path()).map_err(|err| err.to_string())?;
        if !metadata.is_file() {
            continue;
        }
        let path = entry.path();
        let extension = path.extension().and_then(|ext| ext.to_str()).unwrap_or("");
        if !["lua", "luau", "txt"]
            .iter()
            .any(|ext| extension.eq_ignore_ascii_case(ext))
        {
            continue;
        }
        if metadata.len() > super::engine::validation::MAX_SOURCE_BYTES as u64 {
            return Err(format!(
                "Auto Execute: {} excede 1 MiB",
                entry.file_name().to_string_lossy()
            ));
        }
        let content = std::fs::read_to_string(&path).map_err(|err| err.to_string())?;
        if !content.trim().is_empty() {
            files.push((entry.file_name().to_string_lossy().into_owned(), content));
        }
        if files.len() > 100 {
            return Err("Auto Execute aceita até 100 arquivos".into());
        }
    }
    files.sort_by(|a, b| a.0.to_lowercase().cmp(&b.0.to_lowercase()));
    Ok(files)
}

#[tauri::command]
pub async fn engine_auto_execute(
    app: tauri::AppHandle,
    client_id: String,
) -> Result<Vec<String>, String> {
    #[cfg(windows)]
    {
        return tauri::async_runtime::spawn_blocking(move || {
            let pid = client_id
                .parse::<u32>()
                .map_err(|err| format!("Cliente inválido: {err}"))?;
            if !super::engine::clients::discover()?
                .iter()
                .any(|c| c.pid == pid && c.state == "attached")
            {
                return Err("Cliente não conectado".into());
            }
            let directory = crate::desktop::data::resolve_base_dir(&app)?.join("autoexec");
            let mut sent = Vec::new();
            let pending = scripts(&directory)?;
            for (_, source) in &pending {
                super::engine::validation::validate_request(&source, &[client_id.clone()])?;
            }
            for (name, source) in pending {
                if super::engine::sol_mode() {
                    super::engine::send_sol(pid, &source)?;
                } else if super::engine::alpen_mode() {
                    super::engine::alpen::send(pid, &source)?;
                } else {
                    super::engine::velocity::send(pid, &source)?;
                }
                sent.push(name);
            }
            Ok(sent)
        })
        .await
        .map_err(|err| err.to_string())?;
    }
    #[cfg(not(windows))]
    {
        let _ = (app, client_id);
        Err("Auto Execute disponível somente no Windows".into())
    }
}
