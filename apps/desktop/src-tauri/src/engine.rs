//! Contrato de execução. Sem motor conectado, não há execução real.
use serde_json::{json, Value};

const MAX_SOURCE_BYTES: usize = 1024 * 1024;
const MAX_CLIENTS: usize = 16;

#[tauri::command]
pub fn engine_status() -> Value {
    json!({
        "backend": "none",
        "connected": false,
        "supportsExecution": false,
        "message": "Nenhum backend de execução foi configurado."
    })
}

#[tauri::command]
pub fn engine_clients() -> Vec<Value> {
    Vec::new()
}

fn validate_request(source: &str, clients: &[String]) -> Result<(), String> {
    if source.trim().is_empty() {
        return Err("O script está vazio.".into());
    }
    if source.len() > MAX_SOURCE_BYTES {
        return Err("O script excede o limite de 1 MiB.".into());
    }
    if clients.len() > MAX_CLIENTS {
        return Err("Muitos clientes selecionados (máximo de 16).".into());
    }
    if clients.iter().any(|id| id.trim().is_empty()) {
        return Err("Identificador de cliente inválido.".into());
    }
    Ok(())
}

#[tauri::command]
pub fn engine_execute(source: String, clients: Vec<String>) -> Result<Value, String> {
    validate_request(&source, &clients)?;
    Ok(json!({
        "accepted": false,
        "backend": "none",
        "message": "Motor não conectado. O script não foi executado."
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_blank_scripts() {
        assert!(validate_request("  \n", &[]).is_err());
    }

    #[test]
    fn rejects_oversized_scripts() {
        assert!(validate_request(&"a".repeat(MAX_SOURCE_BYTES + 1), &[]).is_err());
    }

    #[test]
    fn accepts_valid_requests_for_future_providers() {
        assert!(validate_request("print('ok')", &["cliente-1".into()]).is_ok());
    }

    #[test]
    fn disconnected_backend_does_not_report_execution() {
        let reply = engine_execute("print('ok')".into(), vec![]).unwrap();
        assert_eq!(reply["accepted"], false);
    }
}
