//! Native application contract. Discovery does not imply attachment or execution.
#[cfg(windows)]
pub(super) mod alpen;
#[cfg(windows)]
pub(super) mod clients;
#[cfg(windows)]
mod injector;
mod installations;
#[cfg(windows)]
mod sol;
mod types;
pub(super) mod validation;
#[cfg(windows)]
pub(super) mod velocity;

use types::{AttachReceipt, EngineClient, EngineStatus, ExecutionReceipt};

#[cfg(windows)]
pub(super) fn alpen_mode() -> bool {
    std::env::var("EXODUS_ENGINE").is_ok_and(|value| value.eq_ignore_ascii_case("alpen"))
}

#[cfg(windows)]
pub(super) fn sol_mode() -> bool {
    std::env::var_os("EXODUS_ENGINE").is_none() && sol::configured()
}

#[cfg(windows)]
pub fn restart_sol_worker() {
    sol::restart();
}

#[cfg(windows)]
pub(super) fn send_sol(pid: u32, source: &str) -> Result<(), String> {
    sol::send(pid, source)
}

#[cfg(windows)]
fn attached(pid: u32) -> bool {
    if sol_mode() {
        sol::attached(pid)
    } else if alpen_mode() {
        alpen::loaded(pid)
    } else {
        velocity::pipe_available(pid)
    }
}

#[tauri::command]
pub async fn engine_status(app: tauri::AppHandle) -> EngineStatus {
    #[cfg(windows)]
    let (configured, attached) = tauri::async_runtime::spawn_blocking(move || {
        let configured = if sol_mode() {
            sol::status().is_ok()
        } else {
            injector::configured(&app, alpen_mode())
                && (!alpen_mode() || alpen::configured_module().is_some())
        };
        let attached = clients::discover()
            .map(|rows| rows.iter().any(|c| c.state == "attached"))
            .unwrap_or(false);
        (configured, attached)
    })
    .await
    .unwrap_or((false, false));
    #[cfg(windows)]
    let ready = configured || attached;
    #[cfg(not(windows))]
    let ready = false;
    #[cfg(not(windows))]
    let _ = app;
    EngineStatus {
        protocol_version: 1,
        state: if ready { "ready" } else { "unavailable" },
        engine: "Exodus Executor",
        error: if ready {
            ""
        } else {
            "Motor indisponível. Consulte engine.log na pasta de dados."
        },
        installed_candidates: installations::discover(),
        max_source_bytes: validation::MAX_SOURCE_BYTES,
    }
}

#[tauri::command]
pub async fn engine_clients() -> Result<Vec<EngineClient>, String> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(clients::discover)
        .await
        .map_err(|error| format!("Falha ao consultar clientes: {error}"))?;
    #[cfg(not(windows))]
    Ok(Vec::new())
}

#[tauri::command]
pub async fn engine_attach(
    app: tauri::AppHandle,
    client_id: String,
) -> Result<AttachReceipt, String> {
    validation::validate_request("attach", std::slice::from_ref(&client_id))?;
    #[cfg(windows)]
    {
        return tauri::async_runtime::spawn_blocking(move || {
            let pid = client_id.parse::<u32>().map_err(|e| e.to_string())?;
            if !clients::discover()?.iter().any(|c| c.pid == pid) {
                return Err("Cliente Roblox não encontrado".into());
            }
            if sol_mode() {
                sol::attach(pid)?;
            } else if alpen_mode() {
                alpen::attach(pid, &app)?;
            } else {
                velocity::attach(pid, &app)?;
            }
            Ok(AttachReceipt { attached: true })
        })
        .await
        .map_err(|error| format!("Falha na tarefa de conexão: {error}"))?;
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        Err("Attach disponível somente no Windows".into())
    }
}

#[tauri::command]
pub async fn engine_execute(
    source: String,
    client_ids: Vec<String>,
) -> Result<ExecutionReceipt, String> {
    validation::validate_request(&source, &client_ids)?;
    #[cfg(windows)]
    {
        return tauri::async_runtime::spawn_blocking(move || {
            let running = clients::discover()?;
            let mut selected = Vec::with_capacity(client_ids.len());
            for id in client_ids {
                let pid = id.parse::<u32>().map_err(|e| e.to_string())?;
                if !running
                    .iter()
                    .any(|c| c.pid == pid && c.state == "attached")
                {
                    return Err(format!("Cliente {pid} não está conectado"));
                }
                selected.push(pid);
            }
            for pid in selected {
                if sol_mode() {
                    sol::send(pid, &source)?;
                } else if alpen_mode() {
                    alpen::send(pid, &source)?;
                } else {
                    velocity::send(pid, &source)?;
                }
            }
            Ok(ExecutionReceipt { accepted: true })
        })
        .await
        .map_err(|error| format!("Falha na tarefa de envio: {error}"))?;
    }
    #[cfg(not(windows))]
    Err("Execução disponível somente no Windows".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(not(windows))]
    #[test]
    fn unsupported_platform_rejects_execution() {
        assert!(tauri::async_runtime::block_on(engine_execute(
            "print(1)".into(),
            vec!["123".into()]
        ))
        .is_err());
    }
}
