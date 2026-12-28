#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod desktop;
mod ui;
mod workspace;
use tauri::Manager;

fn main() {
    let mut builder = tauri::Builder::default();
    if let Some(key) = option_env!("EXODUS_UPDATER_PUBLIC_KEY").filter(|key| !key.is_empty()) {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().pubkey(key).build());
    }
    builder
        .manage(desktop::window::PanelShortcut::default())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED,
                )
                .skip_initial_state("main")
                .build(),
        )
        .setup(|app| {
            // A private package may include module.dll as a Tauri resource.
            // Resolve it at startup so every engine command uses the same path.
            if std::env::var_os("EXODUS_ALPEN_MODULE_PATH").is_none() {
                if let Ok(path) = app
                    .path()
                    .resolve("module.dll", tauri::path::BaseDirectory::Resource)
                {
                    if path.is_file() {
                        std::env::set_var("EXODUS_ALPEN_MODULE_PATH", path);
                        if std::env::var_os("EXODUS_ENGINE").is_none() {
                            std::env::set_var("EXODUS_ENGINE", "alpen");
                        }
                    }
                }
            }
            let dir =
                desktop::data::resolve_base_dir(app.handle()).map_err(std::io::Error::other)?;
            std::env::set_var("EXODUS_DATA_DIR", &dir);
            if std::env::var_os("EXODUS_SOL_WORKER_PATH").is_none() {
                if let Ok(path) = app
                    .path()
                    .resolve("sol_worker.exe", tauri::path::BaseDirectory::Resource)
                {
                    if path.is_file() {
                        std::env::set_var("EXODUS_SOL_WORKER_PATH", path);
                    }
                }
            }
            app.asset_protocol_scope()
                .allow_directory(dir.join("assets"), true)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            workspace::scripts::save_script,
            workspace::storage::read_workspace,
            workspace::storage::write_workspace,
            workspace::autoexec::engine_auto_execute,
            desktop::assets::get_user_assets,
            desktop::update::apply_available_update,
            workspace::engine::engine_status,
            workspace::engine::engine_clients,
            workspace::engine::engine_attach,
            workspace::engine::engine_execute,
            workspace::preferences::get_executor_manifest,
            workspace::preferences::get_executor_options,
            workspace::preferences::set_executor_options,
            desktop::window::set_panel_hotkey,
            desktop::window::set_shortcut_capture,
            desktop::window::restore_window_geometry,
            desktop::window::save_window_geometry,
            ui::preferences::get_ui_manifest,
            ui::preferences::get_ui_options,
            ui::preferences::set_ui_option,
            ui::preferences::save_ui_options,
            desktop::data::get_base_dir,
            desktop::data::set_base_dir,
            desktop::data::pick_base_dir,
            desktop::data::reset_exodus,
            ui::profiles::save_named_config,
            ui::profiles::load_named_config,
            ui::profiles::delete_named_config,
            ui::profiles::clear_configs
        ])
        .run(tauri::generate_context!())
        .expect("Falha ao iniciar o Exodus");
}
