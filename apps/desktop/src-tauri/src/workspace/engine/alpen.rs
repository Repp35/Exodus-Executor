//! Compatibility bridge for the uploaded Alpen payload.
//! The patched payload watches LOCALAPPDATA/Hello_<its PID>.txt.
use std::{
    fs::{self, OpenOptions},
    io::Write,
    os::windows::ffi::OsStrExt,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
    thread,
    time::Duration,
};
use windows_sys::Win32::{
    Foundation::{CloseHandle, INVALID_HANDLE_VALUE},
    Storage::FileSystem::{MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH},
    System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Module32FirstW, Module32NextW, MODULEENTRY32W, TH32CS_SNAPMODULE,
        TH32CS_SNAPMODULE32,
    },
};

static SEND_LOCK: Mutex<()> = Mutex::new(());
static SEQUENCE: AtomicU64 = AtomicU64::new(0);

pub fn configured_module() -> Option<PathBuf> {
    std::env::var_os("EXODUS_ALPEN_MODULE_PATH")
        .map(PathBuf::from)
        .filter(|path| path.is_file())
        .and_then(|path| path.canonicalize().ok())
}

pub fn loaded(pid: u32) -> bool {
    let Some(expected) = configured_module().and_then(|path| path.canonicalize().ok()) else {
        return false;
    };
    // SAFETY: the snapshot owns its own process/module enumeration state.
    let snapshot =
        unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid) };
    if snapshot == INVALID_HANDLE_VALUE {
        return false;
    }
    // SAFETY: MODULEENTRY32W is a plain Win32 struct and dwSize is initialized.
    let mut entry: MODULEENTRY32W = unsafe { std::mem::zeroed() };
    entry.dwSize = std::mem::size_of::<MODULEENTRY32W>() as u32;
    // SAFETY: snapshot and entry are valid throughout the enumeration.
    let mut found = unsafe { Module32FirstW(snapshot, &mut entry) } != 0;
    let mut matched = false;
    while found {
        let end = entry
            .szExePath
            .iter()
            .position(|&c| c == 0)
            .unwrap_or(entry.szExePath.len());
        let path = PathBuf::from(String::from_utf16_lossy(&entry.szExePath[..end]));
        if path.canonicalize().is_ok_and(|candidate| {
            candidate
                .to_string_lossy()
                .eq_ignore_ascii_case(&expected.to_string_lossy())
        }) {
            matched = true;
            break;
        }
        // SAFETY: same live snapshot and initialized entry.
        found = unsafe { Module32NextW(snapshot, &mut entry) } != 0;
    }
    // SAFETY: snapshot is a valid handle returned by CreateToolhelp32Snapshot.
    unsafe {
        CloseHandle(snapshot);
    }
    matched
}

pub fn attach(pid: u32, app: &tauri::AppHandle) -> Result<(), String> {
    let module =
        configured_module().ok_or("Configure EXODUS_ALPEN_MODULE_PATH para a DLL compilada")?;
    super::injector::attach(pid, loaded, "a DLL Alpen no cliente", Some(&module), app)
}

fn script_path(pid: u32) -> Result<PathBuf, String> {
    std::env::var_os("LOCALAPPDATA")
        .map(|base| PathBuf::from(base).join(format!("Hello_{pid}.txt")))
        .ok_or("LOCALAPPDATA não está disponível".into())
}

fn wide(path: &Path) -> Vec<u16> {
    path.as_os_str().encode_wide().chain(Some(0)).collect()
}

pub fn send(pid: u32, source: &str) -> Result<(), String> {
    let _guard = SEND_LOCK.lock().map_err(|e| e.to_string())?;
    if !loaded(pid) {
        return Err(format!("Cliente {pid} sem a DLL Alpen carregada"));
    }
    let target = script_path(pid)?;
    let nonce = SEQUENCE.fetch_add(1, Ordering::Relaxed);
    let temporary = target.with_extension(format!("txt.exodus-{}-{nonce}.tmp", std::process::id()));
    // A trailing comment makes consecutive identical scripts visible to the watcher.
    let content = format!(
        "{source}\n-- Exodus request {}-{nonce}\n",
        std::process::id()
    );
    let result = (|| -> Result<(), String> {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)
            .map_err(|e| format!("Falha ao preparar script: {e}"))?;
        file.write_all(content.as_bytes())
            .and_then(|_| file.sync_all())
            .map_err(|e| format!("Falha ao gravar script: {e}"))?;
        drop(file);
        // SAFETY: both path buffers are valid, terminated UTF-16 strings.
        if unsafe {
            MoveFileExW(
                wide(&temporary).as_ptr(),
                wide(&target).as_ptr(),
                MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
            )
        } == 0
        {
            return Err(format!(
                "Falha ao publicar script: {}",
                std::io::Error::last_os_error()
            ));
        }
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    // This is a polling protocol without acknowledgements. Space consecutive writes.
    if result.is_ok() {
        thread::sleep(Duration::from_millis(75));
    }
    result
}
