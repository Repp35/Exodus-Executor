use crate::workspace::preferences::valid_key;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_window_state::{AppHandleExt, StateFlags, WindowExt};
#[derive(Default)]
pub struct PanelShortcut {
    registered: Mutex<Option<String>>,
    capturing: AtomicBool,
}

#[tauri::command]
pub async fn set_panel_hotkey(
    app: AppHandle,
    state: State<'_, PanelShortcut>,
    key: String,
) -> Result<(), String> {
    if !valid_key(&key) {
        return Err("Escolha uma tecla de função, exceto F2.".into());
    }
    let mut current = state.registered.lock().map_err(|e| e.to_string())?;
    if current.as_deref() == Some(&key) {
        return Ok(());
    }
    let manager = app.global_shortcut();
    let captured_key = key.clone();
    manager
        .on_shortcut(key.as_str(), move |app, _, event| {
            if event.state != ShortcutState::Released {
                return;
            }
            if let Some(window) = app.get_webview_window("main") {
                if app
                    .state::<PanelShortcut>()
                    .capturing
                    .load(Ordering::Relaxed)
                    && window.is_focused().unwrap_or(false)
                {
                    let _ = window.emit("panel-key-captured", &captured_key);
                    return;
                }
                if window.is_minimized().unwrap_or(false) || !window.is_focused().unwrap_or(false) {
                    let _ = window.unminimize();
                    let _ = window.show();
                    let _ = window.set_focus();
                } else {
                    let _ = window.minimize();
                }
            }
        })
        .map_err(|e| e.to_string())?;
    if let Some(old) = current.as_ref() {
        if let Err(err) = manager.unregister(old.as_str()) {
            let _ = manager.unregister(key.as_str());
            return Err(err.to_string());
        }
    }
    *current = Some(key);
    Ok(())
}

#[tauri::command]
pub fn set_shortcut_capture(state: State<'_, PanelShortcut>, active: bool) {
    state.capturing.store(active, Ordering::Relaxed);
}

fn geometry_flags() -> StateFlags {
    StateFlags::POSITION | StateFlags::SIZE | StateFlags::MAXIMIZED
}
#[tauri::command]
pub fn restore_window_geometry(window: tauri::WebviewWindow) -> Result<(), String> {
    window
        .restore_state(geometry_flags())
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub fn save_window_geometry(app: AppHandle) -> Result<(), String> {
    app.save_window_state(geometry_flags())
        .map_err(|e| e.to_string())
}
