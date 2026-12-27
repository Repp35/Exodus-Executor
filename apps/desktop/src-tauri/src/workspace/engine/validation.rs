use std::collections::HashSet;

pub const MAX_SOURCE_BYTES: usize = 1024 * 1024;
const MAX_CLIENTS: usize = 64;

pub fn validate_request(source: &str, client_ids: &[String]) -> Result<(), String> {
    if source.trim().is_empty() {
        return Err("Informe um script não vazio".into());
    }
    if source.len() > MAX_SOURCE_BYTES {
        return Err("O limite de envio é 1 MiB em UTF-8".into());
    }
    if client_ids.is_empty() || client_ids.len() > MAX_CLIENTS {
        return Err("Selecione de 1 a 64 clientes".into());
    }
    let mut seen = HashSet::new();
    for id in client_ids {
        let pid = id
            .parse::<u32>()
            .map_err(|_| "Identificador de cliente inválido")?;
        if pid == 0 || pid.to_string() != *id || !seen.insert(pid) {
            return Err("Identificador de cliente inválido ou duplicado".into());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_utf8_size_and_nonempty_source() {
        let clients = vec!["123".into()];
        assert!(validate_request(" \n", &clients).is_err());
        assert!(validate_request(&"a".repeat(MAX_SOURCE_BYTES), &clients).is_ok());
        assert!(validate_request(&"é".repeat(MAX_SOURCE_BYTES / 2 + 1), &clients).is_err());
    }

    #[test]
    fn validates_client_identifiers_and_count() {
        for id in ["", "0", "-1", "+1", "01", " 1", "4294967296", "abc"] {
            assert!(validate_request("print(1)", &[id.into()]).is_err(), "{id}");
        }
        assert!(validate_request("x", &[]).is_err());
        assert!(validate_request("x", &["1".into(), "1".into()]).is_err());
        assert!(
            validate_request("x", &(1..=65).map(|id| id.to_string()).collect::<Vec<_>>()).is_err()
        );
        assert!(validate_request("x", &["1".into(), "4294967295".into()]).is_ok());
    }
}
