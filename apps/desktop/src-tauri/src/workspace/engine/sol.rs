//! Processo auxiliar do motor MIT; um protocolo local de linhas JSON.
use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    path::PathBuf,
    process::{Child, ChildStdin, Command, Stdio},
    sync::{mpsc, Mutex, OnceLock},
    thread,
    time::Duration,
};

struct Worker {
    child: Child,
    stdin: ChildStdin,
    replies: mpsc::Receiver<Value>,
    next_id: u64,
}

static WORKER: OnceLock<Mutex<Option<Worker>>> = OnceLock::new();

fn slot() -> &'static Mutex<Option<Worker>> {
    WORKER.get_or_init(|| Mutex::new(None))
}

pub fn configured() -> bool {
    std::env::var_os("EXODUS_SOL_WORKER_PATH")
        .map(PathBuf::from)
        .is_some_and(|path| path.is_file())
}

pub fn restart() {
    if let Ok(mut guard) = slot().lock() {
        restart_locked(&mut guard);
    }
}

fn launch() -> Result<Worker, String> {
    let path = std::env::var_os("EXODUS_SOL_WORKER_PATH").ok_or("Motor não instalado")?;
    let data = std::env::var_os("EXODUS_DATA_DIR").ok_or("Pasta de dados não configurada")?;
    let mut child = Command::new(path)
        .creation_flags(0x0800_0000)
        .env("EXODUS_DATA_DIR", data)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|err| format!("Falha ao iniciar motor: {err}"))?;
    let stdin = child.stdin.take().ok_or("Motor sem entrada")?;
    let stdout = child.stdout.take().ok_or("Motor sem saída")?;
    let (sender, replies) = mpsc::channel();
    thread::spawn(move || {
        for line in BufReader::new(stdout).lines() {
            let Ok(line) = line else { break };
            let Ok(response) = serde_json::from_str(&line) else {
                break;
            };
            if sender.send(response).is_err() {
                break;
            }
        }
    });
    Ok(Worker {
        child,
        stdin,
        replies,
        next_id: 0,
    })
}

fn request(command: &str, pid: Option<u32>, source: Option<&str>) -> Result<Value, String> {
    let mut guard = slot().lock().map_err(|err| err.to_string())?;
    if guard
        .as_mut()
        .is_some_and(|worker| worker.child.try_wait().ok().flatten().is_some())
    {
        *guard = None;
    }
    if guard.is_none() {
        *guard = Some(launch()?);
    }
    let worker = guard.as_mut().ok_or("Motor não iniciou")?;
    worker.next_id += 1;
    let id = worker.next_id;
    let line = serde_json::to_string(&json!({
        "id": id,
        "command": command,
        "pid": pid,
        "source": source
    }))
    .map_err(|err| err.to_string())?;
    let transport = worker
        .stdin
        .write_all(line.as_bytes())
        .and_then(|_| worker.stdin.write_all(b"\n"))
        .and_then(|_| worker.stdin.flush())
        .map_err(|err| format!("Falha ao enviar comando ao motor: {err}"))
        .and_then(|_| {
            worker
                .replies
                .recv_timeout(Duration::from_secs(45))
                .map_err(|err| format!("Motor não respondeu: {err}"))
        });
    let response = match transport {
        Ok(response) if response["id"].as_u64() == Some(id) => response,
        Ok(_) => {
            restart_locked(&mut guard);
            return Err("Resposta fora de ordem do motor".into());
        }
        Err(error) => {
            restart_locked(&mut guard);
            return Err(error);
        }
    };
    if response["ok"].as_bool() != Some(true) {
        return Err(response["error"]
            .as_str()
            .unwrap_or("Falha no motor")
            .to_string());
    }
    Ok(response["value"].clone())
}

fn restart_locked(guard: &mut Option<Worker>) {
    if let Some(mut worker) = guard.take() {
        let _ = worker.child.kill();
        let _ = worker.child.wait();
    }
}

pub fn status() -> Result<Option<(u32, bool)>, String> {
    let value = request("status", None, None)?;
    Ok(value["pid"]
        .as_u64()
        .and_then(|pid| u32::try_from(pid).ok())
        .map(|pid| (pid, value["attached"].as_bool() == Some(true))))
}

pub fn attached(pid: u32) -> bool {
    status()
        .ok()
        .flatten()
        .is_some_and(|(found, ready)| found == pid && ready)
}

pub fn attach(pid: u32) -> Result<(), String> {
    let value = request("attach", Some(pid), None)?;
    if value["attached"].as_bool() == Some(true) {
        Ok(())
    } else {
        Err("O motor não confirmou a conexão".into())
    }
}

pub fn send(pid: u32, source: &str) -> Result<(), String> {
    let value = request("execute", Some(pid), Some(source))?;
    if value["accepted"].as_bool() == Some(true) {
        Ok(())
    } else {
        Err("O motor não confirmou o envio".into())
    }
}
