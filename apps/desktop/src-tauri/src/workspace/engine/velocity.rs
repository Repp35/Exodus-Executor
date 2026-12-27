//! Host side of the Velocity named-pipe protocol. The injector and the
//! in-process Luau payload are separate components, not provided by this file.
use std::{
    fs::OpenOptions,
    io::Write,
    path::PathBuf,
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};
use windows_sys::Win32::System::Pipes::WaitNamedPipeW;

const PIPE_PREFIX: &str = r"\\.\pipe\uoQcySKXSUxxJNpVQyatpHQwYoGfhcbh_";
const ATTACH_TIMEOUT: Duration = Duration::from_secs(15);

fn pipe_path(pid: u32) -> String {
    format!("{PIPE_PREFIX}{pid}")
}

pub fn pipe_available(pid: u32) -> bool {
    let name: Vec<u16> = pipe_path(pid).encode_utf16().chain(Some(0)).collect();
    // SAFETY: name is a terminated UTF-16 buffer valid for the duration of the call.
    if unsafe { WaitNamedPipeW(name.as_ptr(), 1) } != 0 {
        return true;
    }
    // An existing single-instance server may be servicing another request.
    matches!(std::io::Error::last_os_error().raw_os_error(), Some(121 | 231))
}

/// An injector is explicitly supplied by the operator. It must accept a
/// decimal PID, check the target build, load a compatible payload and start
/// the named-pipe server. Exit code alone does not establish attachment.
pub fn attach(pid: u32) -> Result<(), String> {
    if pipe_available(pid) {
        return Ok(());
    }
    let path = std::env::var_os("EXODUS_INJECTOR_PATH")
        .filter(|p| !p.is_empty())
        .map(PathBuf::from)
        .ok_or("Configure EXODUS_INJECTOR_PATH para um injetor compatível")?;
    if !path.is_file() {
        return Err("O injetor configurado não é um arquivo".into());
    }
    let mut child = Command::new(&path)
        .arg(pid.to_string())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Falha ao iniciar injetor: {e}"))?;
    let started = Instant::now();
    loop {
        if pipe_available(pid) {
            return Ok(());
        }
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            // The payload can start its pipe just after the injector exits.
            for _ in 0..10 {
                if pipe_available(pid) {
                    return Ok(());
                }
                thread::sleep(Duration::from_millis(100));
            }
            return Err(format!(
                "Injetor terminou ({status}), mas o canal do cliente não apareceu"
            ));
        }
        if started.elapsed() >= ATTACH_TIMEOUT {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Tempo esgotado aguardando o attach".into());
        }
        thread::sleep(Duration::from_millis(100));
    }
}

fn encode_base64(data: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut result = String::with_capacity(data.len().div_ceil(3) * 4);
    for chunk in data.chunks(3) {
        let a = chunk[0];
        let b = *chunk.get(1).unwrap_or(&0);
        let c = *chunk.get(2).unwrap_or(&0);
        result.push(TABLE[(a >> 2) as usize] as char);
        result.push(TABLE[(((a & 3) << 4) | (b >> 4)) as usize] as char);
        result.push(if chunk.len() > 1 {
            TABLE[(((b & 15) << 2) | (c >> 6)) as usize] as char
        } else {
            '='
        });
        result.push(if chunk.len() > 2 {
            TABLE[(c & 63) as usize] as char
        } else {
            '='
        });
    }
    result
}

pub fn send(pid: u32, source: &str) -> Result<(), String> {
    if !pipe_available(pid) {
        return Err(format!("Cliente {pid} sem attach"));
    }
    let mut pipe = OpenOptions::new()
        .write(true)
        .open(pipe_path(pid))
        .map_err(|e| format!("Falha ao abrir canal do cliente {pid}: {e}"))?;
    pipe.write_all(encode_base64(source.as_bytes()).as_bytes())
        .map_err(|e| format!("Falha ao enviar para cliente {pid}: {e}"))?;
    pipe.flush()
        .map_err(|e| format!("Falha ao concluir envio para cliente {pid}: {e}"))
}

#[cfg(test)]
mod tests {
    use super::encode_base64;

    #[test]
    fn base64_matches_pipe_payload_format() {
        assert_eq!(encode_base64(b""), "");
        assert_eq!(encode_base64(b"f"), "Zg==");
        assert_eq!(encode_base64(b"fo"), "Zm8=");
        assert_eq!(encode_base64(b"foo"), "Zm9v");
        assert_eq!(encode_base64("é".as_bytes()), "w6k=");
    }
}
