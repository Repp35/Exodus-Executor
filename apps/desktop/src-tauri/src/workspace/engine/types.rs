use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineStatus {
    pub protocol_version: u32,
    pub state: &'static str,
    pub engine: &'static str,
    pub error: &'static str,
    pub installed_candidates: Vec<String>,
    pub max_source_bytes: usize,
}

#[derive(Serialize)]
pub struct EngineClient {
    pub id: String,
    pub name: String,
    pub pid: u32,
    pub version: Option<String>,
    pub state: &'static str,
}

/// Acceptance is an explicit acknowledgement, never proof of script completion.
#[derive(Serialize)]
pub struct ExecutionReceipt {
    pub accepted: bool,
}

#[derive(Serialize)]
pub struct AttachReceipt {
    pub attached: bool,
}
