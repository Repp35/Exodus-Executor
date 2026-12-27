//! Read-only discovery of running Roblox Player processes for the Exodus engine.
use serde_json::{json, Value};

#[repr(C)]
struct ProcessEntry32W {
    size: u32,
    usage: u32,
    pid: u32,
    default_heap_id: usize,
    module_id: u32,
    threads: u32,
    parent_pid: u32,
    priority: i32,
    flags: u32,
    exe_file: [u16; 260],
}

#[link(name = "kernel32")]
extern "system" {
    fn CreateToolhelp32Snapshot(flags: u32, process_id: u32) -> isize;
    fn Process32FirstW(snapshot: isize, entry: *mut ProcessEntry32W) -> i32;
    fn Process32NextW(snapshot: isize, entry: *mut ProcessEntry32W) -> i32;
    fn OpenProcess(access: u32, inherit_handle: i32, process_id: u32) -> isize;
    fn QueryFullProcessImageNameW(process: isize, flags: u32, path: *mut u16, length: *mut u32) -> i32;
    fn CloseHandle(handle: isize) -> i32;
}

fn image_path(pid: u32) -> Option<String> {
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
    let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
    if handle == 0 { return None; }
    let mut path = [0u16; 32768];
    let mut length = path.len() as u32;
    let ok = unsafe { QueryFullProcessImageNameW(handle, 0, path.as_mut_ptr(), &mut length) } != 0;
    unsafe { CloseHandle(handle); }
    ok.then(|| String::from_utf16_lossy(&path[..length as usize]))
}

pub fn discover() -> Result<Vec<Value>, String> {
    const TH32CS_SNAPPROCESS: u32 = 0x0000_0002;
    let snapshot = unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) };
    if snapshot == -1 { return Err(format!("Enumeração de processos: {}", std::io::Error::last_os_error())); }
    let mut entry: ProcessEntry32W = unsafe { std::mem::zeroed() };
    entry.size = std::mem::size_of::<ProcessEntry32W>() as u32;
    let mut rows = Vec::new();
    let mut found = unsafe { Process32FirstW(snapshot, &mut entry) } != 0;
    while found {
        let end = entry.exe_file.iter().position(|&ch| ch == 0).unwrap_or(entry.exe_file.len());
        let name = String::from_utf16_lossy(&entry.exe_file[..end]);
        if name.eq_ignore_ascii_case("RobloxPlayerBeta.exe") {
            let path = image_path(entry.pid);
            let version = path.as_deref().and_then(|path| std::path::Path::new(path).parent())
                .and_then(|parent| parent.file_name()).and_then(|name| name.to_str())
                .filter(|name| name.starts_with("version-")).map(str::to_owned);
            rows.push(json!({ "id": entry.pid.to_string(), "name": format!("Roblox ({})", entry.pid),
                "pid": entry.pid, "version": version, "state": "detected" }));
        }
        found = unsafe { Process32NextW(snapshot, &mut entry) } != 0;
    }
    unsafe { CloseHandle(snapshot); }
    Ok(rows)
}
