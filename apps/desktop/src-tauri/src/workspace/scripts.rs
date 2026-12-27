#[tauri::command]
pub async fn save_script(
    window: tauri::WebviewWindow,
    name: String,
    text: String,
) -> Result<bool, String> {
    let filename = name.rsplit(['/', '\\']).next().unwrap_or("Script.luau");
    let target = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .set_title("Salvar como arquivo")
        .set_file_name(filename)
        .add_filter("Script", &["luau", "lua", "txt"])
        .save_file()
        .await;
    if let Some(file) = target {
        file.write(text.as_bytes())
            .await
            .map_err(|err| err.to_string())?;
        return Ok(true);
    }
    Ok(false)
}
