//! Launches the bundled module loader (or an explicitly configured injector)
//! and checks actual payload readiness before reporting attach.
use std::{
    io::Read,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};
use tauri::{path::BaseDirectory, Manager};

const ATTACH_TIMEOUT: Duration = Duration::from_secs(15);

fn external() -> Option<PathBuf> {
    std::env::var_os("EXODUS_INJECTOR_PATH")
        .map(PathBuf::from)
        .filter(|path| path.is_file())
}

fn bundled(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path()
        .resolve("exodus_injector.exe", BaseDirectory::Resource)
        .ok()
        .filter(|path| path.is_file())
}

pub fn configured(app: &tauri::AppHandle, module: bool) -> bool {
    if module {
        bundled(app).is_some() || external().is_some()
    } else {
        external().is_some()
    }
}

pub fn attach(
    pid: u32,
    ready: impl Fn(u32) -> bool,
    channel: &str,
    module: Option<&Path>,
    app: &tauri::AppHandle,
) -> Result<(), String> {
    if ready(pid) {
        return Ok(());
    }
    let built_in = module.is_some() && external().is_none();
    let path = external()
        .or_else(|| module.and_then(|_| bundled(app)))
        .ok_or("Injetor compatível não encontrado")?;
    if !path.is_file() {
        return Err("O injetor configurado não é um arquivo".into());
    }
    let mut command = Command::new(&path);
    command.arg(pid.to_string());
    if built_in {
        command.arg(module.expect("built-in injector requires module"));
    }
    let mut child = command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Falha ao iniciar injetor: {e}"))?;
    let started = Instant::now();
    loop {
        if ready(pid) {
            return Ok(());
        }
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            // The payload can become ready just after the injector exits.
            for _ in 0..10 {
                if ready(pid) {
                    return Ok(());
                }
                thread::sleep(Duration::from_millis(100));
            }
            let mut detail = String::new();
            if let Some(mut stderr) = child.stderr.take() {
                let _ = stderr.read_to_string(&mut detail);
            }
            return Err(format!(
                "Injetor terminou ({status}), mas {channel} não apareceu: {}",
                detail.trim()
            ));
        }
        if started.elapsed() >= ATTACH_TIMEOUT {
            let _ = child.kill();
            let _ = child.wait();
            return Err(format!("Tempo esgotado aguardando {channel}"));
        }
        thread::sleep(Duration::from_millis(100));
    }
}
