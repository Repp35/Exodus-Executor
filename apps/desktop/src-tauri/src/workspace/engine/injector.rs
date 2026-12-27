//! Launches a user-supplied injector and checks the actual payload readiness.
use std::{
    path::PathBuf,
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};

const ATTACH_TIMEOUT: Duration = Duration::from_secs(15);

pub fn configured() -> bool {
    std::env::var_os("EXODUS_INJECTOR_PATH")
        .is_some_and(|p| std::path::Path::new(&p).is_file())
}

pub fn attach(pid: u32, ready: impl Fn(u32) -> bool, channel: &str) -> Result<(), String> {
    if ready(pid) {
        return Ok(());
    }
    let path = std::env::var_os("EXODUS_INJECTOR_PATH")
        .filter(|p| !p.is_empty())
        .map(PathBuf::from)
        .ok_or("Configure EXODUS_INJECTOR_PATH para um injetor compatível")?;
    if !path.is_file() {
        return Err("O injetor configurado não é um arquivo".into());
    }
    let mut child = Command::new(&path)
        .arg(pid.to_string())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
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
            return Err(format!("Injetor terminou ({status}), mas {channel} não apareceu"));
        }
        if started.elapsed() >= ATTACH_TIMEOUT {
            let _ = child.kill();
            let _ = child.wait();
            return Err(format!("Tempo esgotado aguardando {channel}"));
        }
        thread::sleep(Duration::from_millis(100));
    }
}
