//! Leitura limitada de personalizações do diretório de dados.
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserAssets {
    css: String,
    wallpaper: Option<String>,
    revision: u128,
}

#[tauri::command]
pub fn get_user_assets(app: tauri::AppHandle) -> Result<UserAssets, String> {
    let dir = super::data::resolve_base_dir(&app)?.join("assets");
    let css_path = super::data::checked_path(&dir, std::path::Path::new("custom.css"))?;
    let css = super::data::read_limited(&css_path, 256 * 1024)?;
    if css.len() > 256 * 1024 {
        return Err("CSS excede o limite de 256 KiB".into());
    }
    let mut wallpaper = None;
    let mut revision = 0;
    for extension in ["webp", "png", "jpg"] {
        let path = dir.join(format!("wallpaper.{extension}"));
        if let Ok(meta) = path.metadata() {
            if meta.is_file() && meta.len() <= 16 * 1024 * 1024 {
                revision = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map_or(0, |t| t.as_nanos());
                wallpaper = Some(path.to_string_lossy().into_owned());
                break;
            }
        }
    }
    Ok(UserAssets {
        css: String::from_utf8(css).map_err(|err| err.to_string())?,
        wallpaper,
        revision,
    })
}
