//! Read-only discovery of running Roblox Player processes for the Exodus engine.
use super::types::EngineClient;
use windows_sys::Win32::{
    Foundation::{CloseHandle, HANDLE, INVALID_HANDLE_VALUE},
    System::{
        Diagnostics::ToolHelp::{
            CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
            TH32CS_SNAPPROCESS,
        },
        Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION},
    },
};

// Own every successful Win32 handle so all return paths release it.
struct OwnedHandle(HANDLE);
impl Drop for OwnedHandle {
    fn drop(&mut self) {
        // SAFETY: the handle is valid and uniquely owned by this guard.
        unsafe {
            CloseHandle(self.0);
        }
    }
}

fn image_path(pid: u32) -> Option<String> {
    // SAFETY: only limited read-only process information is requested.
    let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
    if handle.is_null() {
        return None;
    }
    let handle = OwnedHandle(handle);
    let mut path = [0u16; 32768];
    let mut length = path.len() as u32;
    // SAFETY: the buffer is writable for the advertised capacity; handle is live.
    let ok =
        unsafe { QueryFullProcessImageNameW(handle.0, 0, path.as_mut_ptr(), &mut length) } != 0;
    (ok && length as usize <= path.len())
        .then(|| String::from_utf16_lossy(&path[..length as usize]))
}

pub fn discover() -> Result<Vec<EngineClient>, String> {
    // SAFETY: snapshot creation takes no borrowed pointers.
    let snapshot = unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) };
    if snapshot == INVALID_HANDLE_VALUE {
        return Err(format!(
            "Enumeração de processos: {}",
            std::io::Error::last_os_error()
        ));
    }
    let snapshot = OwnedHandle(snapshot);
    // SAFETY: PROCESSENTRY32W is a Win32 POD; dwSize is initialized before use.
    let mut entry: PROCESSENTRY32W = unsafe { std::mem::zeroed() };
    entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
    let mut rows = Vec::new();
    // SAFETY: snapshot and entry remain valid for the duration of enumeration.
    let mut found = unsafe { Process32FirstW(snapshot.0, &mut entry) } != 0;
    while found {
        let end = entry
            .szExeFile
            .iter()
            .position(|&ch| ch == 0)
            .unwrap_or(entry.szExeFile.len());
        let name = String::from_utf16_lossy(&entry.szExeFile[..end]);
        if name.eq_ignore_ascii_case("RobloxPlayerBeta.exe") {
            let path = image_path(entry.th32ProcessID);
            let version = path
                .as_deref()
                .and_then(|path| std::path::Path::new(path).parent())
                .and_then(|parent| parent.file_name())
                .and_then(|name| name.to_str())
                .filter(|name| name.starts_with("version-"))
                .map(str::to_owned);
            rows.push(EngineClient {
                id: entry.th32ProcessID.to_string(),
                name: format!("Roblox ({})", entry.th32ProcessID),
                pid: entry.th32ProcessID,
                version,
                state: if super::velocity::pipe_available(entry.th32ProcessID) {
                    "attached"
                } else {
                    "detected"
                },
            });
        }
        // SAFETY: same live snapshot and initialized entry as Process32FirstW.
        found = unsafe { Process32NextW(snapshot.0, &mut entry) } != 0;
    }
    // Capture before any handle is dropped. ERROR_NO_MORE_FILES is normal;
    // other failures must not look like successful (possibly empty) discovery.
    let error = std::io::Error::last_os_error();
    if error.raw_os_error() != Some(windows_sys::Win32::Foundation::ERROR_NO_MORE_FILES as i32) {
        return Err(format!("Enumeração de processos: {error}"));
    }
    rows.sort_by_key(|client| client.pid);
    Ok(rows)
}
