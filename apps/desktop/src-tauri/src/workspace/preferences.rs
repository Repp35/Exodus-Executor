use serde_json::{Map, Value};
use std::sync::Mutex;
use tauri::AppHandle;

const MANIFEST: &str = include_str!("../../../frontend/app/preferences.json");
static WRITE_LOCK: Mutex<()> = Mutex::new(());
fn manifest() -> Value {
    serde_json::from_str(MANIFEST).expect("frontend/app/preferences.json inválido")
}

#[tauri::command]
pub fn get_executor_manifest() -> Value {
    manifest()
}

fn normalize(values: &Value) -> Value {
    let mut result = Map::new();
    fn collect(components: &Value, values: &Value, result: &mut Map<String, Value>) {
        for item in components.as_array().unwrap() {
            if item["components"].is_array() {
                collect(&item["components"], values, result);
                continue;
            }
            if item["persist"].as_bool() == Some(false) {
                continue;
            }
            let id = item["id"].as_str().unwrap();
            let value = &values[id];
            let valid = match item["type"].as_str() {
                Some("toggle") => value.is_boolean(),
                Some("slider") => value.as_i64().is_some_and(|v| {
                    v >= item["min"].as_i64().unwrap() && v <= item["max"].as_i64().unwrap()
                }),
                Some("keybind") => value.as_str().is_some_and(valid_key),
                _ => false,
            };
            result.insert(
                id.to_string(),
                if valid {
                    value.clone()
                } else {
                    item["default"].clone()
                },
            );
        }
    }
    for section in manifest()["sections"].as_array().unwrap() {
        collect(&section["components"], values, &mut result);
    }
    if result["keyMin"] == result["keyExec"] {
        result.insert("keyMin".into(), Value::String("F9".into()));
        result.insert("keyExec".into(), Value::String("F5".into()));
    }
    Value::Object(result)
}

pub(crate) fn valid_key(key: &str) -> bool {
    matches!(
        key,
        "F1" | "F3" | "F4" | "F5" | "F6" | "F7" | "F8" | "F9" | "F10" | "F11" | "F12"
    )
}

#[tauri::command]
pub fn get_executor_options(app: AppHandle) -> Result<Value, String> {
    let _guard = WRITE_LOCK.lock().map_err(|err| err.to_string())?;
    let path = crate::desktop::data::resolve_base_dir(&app)?.join("executor-options.json");
    let value = match std::fs::read_to_string(path) {
        Ok(text) => serde_json::from_str(&text).map_err(|err| err.to_string())?,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Value::Null,
        Err(e) => return Err(e.to_string()),
    };
    Ok(normalize(&value))
}

#[tauri::command]
pub fn set_executor_options(app: AppHandle, values: Value) -> Result<(), String> {
    let _guard = WRITE_LOCK.lock().map_err(|err| err.to_string())?;
    let path = crate::desktop::data::resolve_base_dir(&app)?.join("executor-options.json");
    let data = serde_json::to_vec_pretty(&normalize(&values)).map_err(|err| err.to_string())?;
    crate::desktop::data::write_atomic(&path, &data)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn defaults_and_invalid_values() {
        let d = normalize(&Value::Null);
        for id in [
            "autoAttach",
            "autoExecute",
            "multiInstance",
            "autoReconnect",
        ] {
            assert_eq!(d[id], false);
        }
        assert_eq!(d["restoreTabs"], true);
        assert_eq!(d["wordWrap"], true);
        let d = normalize(
            &serde_json::json!({"keyMin":"F2","keyExec":"abc","editorFontSize":100,"autoExecute":false}),
        );
        assert_eq!(d["keyMin"], "F9");
        assert_eq!(d["keyExec"], "F5");
        assert_eq!(d["editorFontSize"], 13);
        assert_eq!(d["autoExecute"], false);
        let collision = normalize(&serde_json::json!({"keyMin":"F8","keyExec":"F8"}));
        assert_eq!(collision["keyMin"], "F9");
        assert_eq!(collision["keyExec"], "F5");
    }
}
