// Bridge to a locally running Xeno instance. No third-party binary is bundled or launched.
#[cfg(windows)]
mod platform {
    use serde_json::{json, Value};
    use std::{io::{Read, Write}, net::{SocketAddr, TcpStream}, process::Command, time::Duration};

    fn csv_fields(line: &str) -> Vec<String> {
        let mut fields = Vec::new();
        let mut field = String::new();
        let mut quoted = false;
        let mut chars = line.chars().peekable();
        while let Some(ch) = chars.next() {
            match ch {
                '"' if quoted && chars.peek() == Some(&'"') => { field.push('"'); chars.next(); }
                '"' => quoted = !quoted,
                ',' if !quoted => { fields.push(std::mem::take(&mut field)); }
                _ => field.push(ch),
            }
        }
        fields.push(field);
        fields
    }

    fn pids() -> Result<Vec<u32>, String> {
        let output = Command::new("tasklist")
            .args(["/FI", "IMAGENAME eq RobloxPlayerBeta.exe", "/FO", "CSV", "/NH"])
            .output()
            .map_err(|e| format!("Não foi possível listar processos: {e}"))?;
        if !output.status.success() { return Err("A listagem de processos falhou".into()); }
        let mut ids = Vec::new();
        for line in String::from_utf8_lossy(&output.stdout).lines() {
            let fields = csv_fields(line.trim());
            if fields.first().is_some_and(|name| name.eq_ignore_ascii_case("RobloxPlayerBeta.exe")) {
                if let Some(id) = fields.get(1).and_then(|s| s.replace(',', "").parse().ok()) {
                    ids.push(id);
                }
            }
        }
        ids.sort_unstable();
        ids.dedup();
        Ok(ids)
    }

    pub fn list_clients() -> Result<Vec<Value>, String> {
        Ok(pids()?.into_iter().map(|id| json!({
            "id": id, "name": format!("Roblox (PID {id})")
        })).collect())
    }

    fn post(path: &str, body: &str) -> Result<String, String> {
        let address = SocketAddr::from(([127, 0, 0, 1], 19283));
        let mut stream = TcpStream::connect_timeout(&address, Duration::from_secs(2))
            .map_err(|_| "Xeno não está acessível em 127.0.0.1:19283".to_string())?;
        stream.set_read_timeout(Some(Duration::from_secs(5))).map_err(|e| e.to_string())?;
        stream.set_write_timeout(Some(Duration::from_secs(5))).map_err(|e| e.to_string())?;
        write!(stream, "POST {path} HTTP/1.0\r\nHost: localhost\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len())
            .and_then(|_| stream.write_all(body.as_bytes()))
            .map_err(|e| format!("Falha ao enviar script: {e}"))?;
        let mut bytes = Vec::new();
        stream.take(64 * 1024).read_to_end(&mut bytes)
            .map_err(|e| format!("Sem resposta do Xeno: {e}"))?;
        let response = String::from_utf8_lossy(&bytes);
        let (headers, payload) = response.split_once("\r\n\r\n")
            .ok_or("Resposta HTTP inválida do Xeno")?;
        let status = headers.lines().next().and_then(|line| line.split_whitespace().nth(1))
            .and_then(|code| code.parse::<u16>().ok()).ok_or("Status HTTP inválido")?;
        if status != 200 {
            return Err(format!("Xeno retornou HTTP {status}: {}", payload.trim().chars().take(300).collect::<String>()));
        }
        Ok(payload.to_string())
    }

    pub fn execute_script(pid: u32, source: String) -> Result<(), String> {
        if source.trim().is_empty() { return Err("O script está vazio".into()); }
        if source.len() > 1024 * 1024 { return Err("O script excede 1 MiB".into()); }
        if !pids()?.contains(&pid) { return Err(format!("O processo Roblox {pid} não está ativo")); }
        // Xeno's /loadstring endpoint may return HTTP 200 even when its internal call fails.
        let result = post("/compilable", &source)?;
        if result.trim() != "success" { return Err(format!("Erro de compilação: {}", result.trim().chars().take(300).collect::<String>())); }
        post(&format!("/loadstring?n=Exodus&pid={pid}&cn=Exodus"), &source)?;
        Ok(())
    }
}

#[tauri::command]
pub fn list_roblox_clients() -> Result<Vec<serde_json::Value>, String> {
    #[cfg(windows)] { platform::list_clients() }
    #[cfg(not(windows))] { Err("A integração com Xeno requer Windows".into()) }
}

#[tauri::command]
pub fn execute_roblox_script(pid: u32, source: String) -> Result<(), String> {
    #[cfg(windows)] { platform::execute_script(pid, source) }
    #[cfg(not(windows))] { let _ = (pid, source); Err("A integração com Xeno requer Windows".into()) }
}
