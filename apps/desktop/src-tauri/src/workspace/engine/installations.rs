// Diagnostic only: a folder may not be the version of a running process.
#[cfg(windows)]
pub fn discover() -> Vec<String> {
    let Some(base) = std::env::var_os("LOCALAPPDATA") else {
        return Vec::new();
    };
    let Ok(entries) = std::fs::read_dir(std::path::PathBuf::from(base).join("Roblox/Versions"))
    else {
        return Vec::new();
    };
    let mut versions: Vec<String> = entries
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().into_owned();
            (name.starts_with("version-") && entry.path().join("RobloxPlayerBeta.exe").is_file())
                .then_some(name)
        })
        .collect();
    versions.sort();
    versions
}

#[cfg(not(windows))]
pub fn discover() -> Vec<String> {
    Vec::new()
}
