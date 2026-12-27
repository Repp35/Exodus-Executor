//! UI lib: o manifesto `frontend/ui/settings/preferences.json` é a fonte da verdade sobre quais
//! componentes a Config da UI tem e o que cada um faz — e o Rust é o
//! controlador de verdade, não só declaração.
//!
//! O Rust embute o `frontend/ui/settings/preferences.json` em tempo de compilação e entrega ele para o
//! frontend pelo comando `get_ui_manifest`. O frontend monta as seções
//! pela API (`AddSection` + `AddToggle`/`AddSlider`/...) a partir dele.
//!
//! Os valores das opções da UI também moram no Rust: `get_ui_options`
//! lê os valores salvos em disco (`options.json` na pasta do executor)
//! e `set_ui_option` grava cada mudança. O frontend carrega esses
//! valores na abertura e espelha cada mudança de volta. Só ids do
//! manifesto entram aqui — nada de executor: sem executar, sem attach,
//! sem clientes, sem scripts, sem Output. Isso volta no app do executor,
//! quando o back existir, e não na lib.

use serde_json::{Map, Value};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
static SAVE_LOCK: Mutex<()> = Mutex::new(());

/// Tipos de componente que a UI lib sabe montar. O `type` do `frontend/ui/settings/preferences.json`
/// tem que ser um desses; qualquer outro é erro de manifesto.
const KNOWN_TYPES: [&str; 21] = [
    "toggle",
    "checkbox",
    "slider",
    "number",
    "stepper",
    "input",
    "keybind",
    "colorpicker",
    "dropdown",
    "segmented",
    "rate",
    "button",
    "progressbar",
    "readout",
    "label",
    "paragraph",
    "display",
    "alert",
    "group",
    "row",
    "section",
];

static MANIFEST: &str = include_str!("../../../frontend/ui/settings/preferences.json");

fn parsed() -> &'static Value {
    static PARSED: OnceLock<Value> = OnceLock::new();
    PARSED.get_or_init(|| {
        let value: Value =
            serde_json::from_str(MANIFEST).expect("frontend/ui/settings/preferences.json inválido");
        validate(&value).expect("frontend/ui/settings/preferences.json inválido");
        value
    })
}

/// Valida o manifesto: toda seção tem `name` e `components`, todo
/// componente tem `id` e `type` conhecido. Grupo aninha componentes.
pub fn validate(value: &Value) -> Result<(), String> {
    let sections = value["sections"]
        .as_array()
        .ok_or("frontend/ui/settings/preferences.json: falta `sections`")?;
    for section in sections {
        let name = section["name"].as_str().unwrap_or("?");
        let components = section["components"].as_array().ok_or_else(|| {
            format!("frontend/ui/settings/preferences.json: seção `{name}` sem `components`")
        })?;
        for component in components {
            validate_component(component, name)?;
        }
    }
    Ok(())
}

fn validate_component(component: &Value, section: &str) -> Result<(), String> {
    let kind = component["type"].as_str().ok_or_else(|| {
        format!("frontend/ui/settings/preferences.json: componente sem `type` na seção `{section}`")
    })?;
    if !KNOWN_TYPES.contains(&kind) {
        return Err(format!(
            "frontend/ui/settings/preferences.json: componente com type desconhecido `{kind}` na seção `{section}`"
        ));
    }
    // Linha não tem id, só agrupa; grupo tem id e aninha componentes.
    if kind == "row" || kind == "group" || kind == "section" {
        let inner = component["components"].as_array().ok_or_else(|| {
            format!("frontend/ui/settings/preferences.json: `{kind}` sem `components` na seção `{section}`")
        })?;
        for child in inner {
            validate_component(child, section)?;
        }
        if kind == "row" || kind == "section" {
            return Ok(());
        }
    }
    let id = component["id"].as_str().ok_or_else(|| {
        format!("frontend/ui/settings/preferences.json: componente sem `id` na seção `{section}`")
    })?;
    let _ = id;
    Ok(())
}

/// O manifesto inteiro, para o frontend montar a Config pela API.
#[tauri::command]
pub fn get_ui_manifest() -> Result<Value, String> {
    Ok(parsed().clone())
}

/// Onde os valores das opções da UI ficam salvos em disco: na pasta do
/// executor, junto com o resto dos arquivos da UI.
fn options_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(crate::desktop::data::resolve_base_dir(app)?.join("options.json"))
}

/// Lê os valores salvos, mantendo só ids que existem no manifesto.
fn read_options(app: &tauri::AppHandle) -> Result<Map<String, Value>, String> {
    let path = options_path(app)?;
    let text = match std::fs::read_to_string(&path) {
        Ok(text) => text,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(Map::new()),
        Err(err) => return Err(err.to_string()),
    };
    let value: Value = serde_json::from_str(&text).map_err(|err| err.to_string())?;
    let ids = component_ids();
    let mut kept = Map::new();
    if let Some(saved) = value.as_object() {
        for (id, v) in saved {
            if ids.iter().any(|known| known == id) {
                kept.insert(id.clone(), v.clone());
            }
        }
    }
    Ok(kept)
}

/// Os valores salvos das opções da UI. O frontend carrega na abertura
/// e usa como valor inicial de cada componente do manifesto.
#[tauri::command]
pub fn get_ui_options(app: tauri::AppHandle) -> Result<Value, String> {
    Ok(Value::Object(read_options(&app)?))
}

/// Grava o valor de uma opção da UI em disco. Só aceita id do manifesto;
/// qualquer outro id é erro, não entra no arquivo.
#[tauri::command]
pub fn set_ui_option(app: tauri::AppHandle, id: String, value: Value) -> Result<(), String> {
    if !component_ids().iter().any(|known| known == &id) {
        return Err(format!(
            "frontend/ui/settings/preferences.json: opção desconhecida `{id}`"
        ));
    }
    let _guard = SAVE_LOCK.lock().map_err(|e| e.to_string())?;
    let mut saved = read_options(&app)?;
    saved.insert(id, value);
    let path = options_path(&app)?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|err| err.to_string())?;
    }
    let text =
        serde_json::to_string_pretty(&Value::Object(saved)).map_err(|err| err.to_string())?;
    crate::desktop::data::write_atomic(&path, text.as_bytes())
}

/// Os ids de todos os componentes do manifesto, incluindo os de grupos.
pub fn component_ids() -> Vec<String> {
    fn collect(component: &Value, out: &mut Vec<String>) {
        if let Some(id) = component["id"].as_str() {
            out.push(id.to_string());
        }
        if let Some(inner) = component["components"].as_array() {
            for child in inner {
                collect(child, out);
            }
        }
    }
    let mut ids = Vec::new();
    if let Some(sections) = parsed()["sections"].as_array() {
        for section in sections {
            if let Some(components) = section["components"].as_array() {
                for component in components {
                    collect(component, &mut ids);
                }
            }
        }
    }
    ids
}

#[tauri::command]
pub fn save_ui_options(app: tauri::AppHandle, values: Value) -> Result<(), String> {
    let _guard = SAVE_LOCK.lock().map_err(|e| e.to_string())?;
    let mut saved = Map::new();
    let accepted = component_ids();
    if let Some(input) = values.as_object() {
        for (id, value) in input {
            if accepted.contains(id) {
                saved.insert(id.clone(), value.clone());
            }
        }
    }
    let path = options_path(&app)?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let bytes = serde_json::to_vec_pretty(&saved).map_err(|e| e.to_string())?;
    crate::desktop::data::write_atomic(&path, &bytes)
}
