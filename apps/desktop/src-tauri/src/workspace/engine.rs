use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::State;

#[derive(Default)]
pub struct EngineState {
    #[cfg(windows)]
    dll: Mutex<Option<libloading::Library>>,
    #[cfg(not(windows))]
    _unused: Mutex<()>,
}

#[cfg(windows)]
mod xeno {
    use super::*;
    use libloading::Symbol;
    use std::ffi::{c_char, CStr, CString};

    #[repr(C)]
    struct ClientInfo {
        version: *const c_char,
        name: *const c_char,
        id: i32,
    }

    type Initialize = unsafe extern "C" fn();
    type GetClients = unsafe extern "C" fn() -> *const ClientInfo;
    type Execute = unsafe extern "C" fn(*const c_char, *const *const c_char, i32);

    fn load(dll: &mut Option<libloading::Library>) -> Result<&libloading::Library, String> {
        if dll.is_none() {
            let path = std::env::current_exe()
                .map_err(|e| e.to_string())?
                .parent()
                .ok_or("Diretório do aplicativo indisponível")?
                .join("Xeno.dll");
            if !path.is_file() {
                return Err(format!("Xeno.dll não encontrada em {}", path.display()));
            }
            // The DLL stays loaded for the lifetime of the process: Initialize starts native threads.
            let library = unsafe { libloading::Library::new(&path) }
                .map_err(|e| format!("Falha ao carregar Xeno.dll: {e}"))?;
            unsafe {
                let initialize: Symbol<Initialize> = library.get(b"Initialize\0")
                    .map_err(|e| format!("DLL sem Initialize: {e}"))?;
                let _: Symbol<GetClients> = library.get(b"GetClients\0")
                    .map_err(|e| format!("DLL sem GetClients: {e}"))?;
                let _: Symbol<Execute> = library.get(b"Execute\0")
                    .map_err(|e| format!("DLL sem Execute: {e}"))?;
                initialize();
            }
            *dll = Some(library);
        }
        Ok(dll.as_ref().unwrap())
    }

    pub fn clients(state: &EngineState) -> Result<Value, String> {
        let mut dll = state.dll.lock().map_err(|e| e.to_string())?;
        let library = load(&mut dll)?;
        let mut rows = Vec::new();
        unsafe {
            let get: Symbol<GetClients> = library.get(b"GetClients\0").map_err(|e| e.to_string())?;
            let pointer = get();
            if pointer.is_null() { return Ok(json!(rows)); }
            // The Xeno ABI ends its array with a null name. Copy all strings while holding our lock.
            for i in 0..256 {
                let item = &*pointer.add(i);
                if item.name.is_null() { break; }
                if item.id <= 0 { continue; }
                let name = CStr::from_ptr(item.name).to_string_lossy().into_owned();
                if name.is_empty() || name == "N/A" { continue; }
                rows.push(json!({"id": item.id, "name": name}));
            }
        }
        Ok(json!(rows))
    }

    pub fn execute(state: &EngineState, script: String, ids: Vec<i32>) -> Result<Value, String> {
        if script.trim().is_empty() { return Err("O script está vazio".into()); }
        if script.len() > 1024 * 1024 { return Err("Script acima de 1 MiB".into()); }
        if ids.is_empty() { return Err("Selecione ao menos um cliente".into()); }
        if ids.len() > 256 || ids.iter().any(|id| *id <= 0) || {
            let mut unique = std::collections::HashSet::new();
            ids.iter().any(|id| !unique.insert(id))
        } { return Err("Lista de clientes inválida".into()); }
        let source = CString::new(script).map_err(|_| "Script contém byte nulo")?;
        let mut dll = state.dll.lock().map_err(|e| e.to_string())?;
        let library = load(&mut dll)?;
        let mut names = Vec::new();
        unsafe {
            let get: Symbol<GetClients> = library.get(b"GetClients\0").map_err(|e| e.to_string())?;
            let pointer = get();
            if pointer.is_null() { return Err("Nenhum cliente conectado".into()); }
            for id in ids.iter().copied() {
                let mut found = None;
                for i in 0..256 {
                    let item = &*pointer.add(i);
                    if item.name.is_null() { break; }
                    if item.id == id { found = Some(CStr::from_ptr(item.name).to_owned()); break; }
                }
                names.push(found.ok_or_else(|| format!("Cliente {id} não está mais conectado"))?);
            }
            // The Xeno export selects by username rather than PID. Reject ambiguous names,
            // including duplicates among clients that were not selected.
            for name in &names {
                let mut matches = 0;
                for i in 0..256 {
                    let item = &*pointer.add(i);
                    if item.name.is_null() { break; }
                    if CStr::from_ptr(item.name) == name.as_c_str() { matches += 1; }
                }
                if matches != 1 { return Err("Nome de cliente ambíguo na DLL Xeno".into()); }
            }
            let pointers: Vec<_> = names.iter().map(|name| name.as_ptr()).collect();
            let call: Symbol<Execute> = library.get(b"Execute\0").map_err(|e| e.to_string())?;
            call(source.as_ptr(), pointers.as_ptr(), pointers.len() as i32);
        }
        Ok(json!({"sent": ids.len()}))
    }
}

#[tauri::command]
pub fn engine_clients(state: State<'_, EngineState>) -> Result<Value, String> {
    #[cfg(windows)]
    { xeno::clients(&state) }
    #[cfg(not(windows))]
    { let _ = state; Err("O motor Xeno requer Windows".into()) }
}

#[tauri::command]
pub fn execute_script(state: State<'_, EngineState>, script: String, ids: Vec<i32>) -> Result<Value, String> {
    #[cfg(windows)]
    { xeno::execute(&state, script, ids) }
    #[cfg(not(windows))]
    { let _ = (state, script, ids); Err("O motor Xeno requer Windows".into()) }
}
