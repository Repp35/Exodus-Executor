//! Native application contract. Discovery does not imply attachment or execution.
#[cfg(windows)]
mod clients;
mod installations;
mod types;
mod validation;

use types::{EngineClient, EngineStatus, ExecutionReceipt};

#[tauri::command]
pub fn engine_status() -> EngineStatus {
    EngineStatus {
        protocol_version: 1,
        state: "unavailable",
        engine: "Exodus Executor",
        error: "O motor nativo da Exodus Executor ainda está em desenvolvimento",
        installed_candidates: installations::discover(),
        max_source_bytes: validation::MAX_SOURCE_BYTES,
    }
}

#[tauri::command]
pub fn engine_clients() -> Result<Vec<EngineClient>, String> {
    #[cfg(windows)]
    return clients::discover();
    #[cfg(not(windows))]
    Ok(Vec::new())
}

#[tauri::command]
pub fn engine_execute(source: String, client_ids: Vec<String>) -> Result<ExecutionReceipt, String> {
    validation::validate_request(&source, &client_ids)?;
    Err("O motor nativo da Exodus Executor ainda não está disponível".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unavailable_engine_never_accepts_a_request() {
        assert_eq!(engine_status().state, "unavailable");
        assert!(engine_execute("print(1)".into(), vec!["123".into()]).is_err());
    }
}
