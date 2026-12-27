#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod desktop;
mod workspace;
mod ui;

fn main() {
    tauri::Builder::default()
        .manage(desktop::window::PanelShortcut::default())
        .manage(workspace::engine::EngineState::default())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_window_state::Builder::new()
            .with_state_flags(tauri_plugin_window_state::StateFlags::POSITION | tauri_plugin_window_state::StateFlags::SIZE | tauri_plugin_window_state::StateFlags::MAXIMIZED)
            .skip_initial_state("main").build())
        .invoke_handler(tauri::generate_handler![
            workspace::scripts::save_script,
            workspace::engine::engine_clients,
            workspace::engine::execute_script,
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
            ui::profiles::save_named_config,
            ui::profiles::load_named_config,
            ui::profiles::delete_named_config,
            ui::profiles::clear_configs
        ])
        .run(tauri::generate_context!())
        .expect("Falha ao iniciar o Exodus");
}
