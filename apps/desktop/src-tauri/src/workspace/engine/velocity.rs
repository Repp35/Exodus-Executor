//! Host side of the Velocity named-pipe protocol. The injector and the
//! in-process Luau payload are separate components, not provided by this file.
use std::{fs::OpenOptions, io::Write};
use windows_sys::Win32::System::Pipes::WaitNamedPipeW;

const PIPE_PREFIX: &str = r"\\.\pipe\uoQcySKXSUxxJNpVQyatpHQwYoGfhcbh_";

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
    matches!(
        std::io::Error::last_os_error().raw_os_error(),
        Some(121 | 231)
    )
}

pub fn attach(pid: u32, app: &tauri::AppHandle) -> Result<(), String> {
    super::injector::attach(pid, pipe_available, "o canal do cliente", None, app)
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
