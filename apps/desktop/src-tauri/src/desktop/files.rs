//! Confined, bounded access to application data files.
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

pub(crate) fn is_link(metadata: &std::fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        metadata.file_attributes() & 0x400 != 0
    }
    #[cfg(not(windows))]
    metadata.file_type().is_symlink()
}

/// Reject links and Windows junctions before accessing application-owned files.
pub fn checked_path(base: &Path, relative: &Path) -> Result<PathBuf, String> {
    let mut path = base.to_path_buf();
    let check = |path: &Path| match std::fs::symlink_metadata(path) {
        Ok(meta) if is_link(&meta) => {
            Err("Links e junctions não são permitidos na pasta de dados".into())
        }
        Ok(_) => Ok(()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(err) => Err(err.to_string()),
    };
    check(&path)?;
    for part in relative.components() {
        if !matches!(part, std::path::Component::Normal(_)) {
            return Err("Caminho fora da pasta de dados".into());
        }
        path.push(part);
        check(&path)?;
    }
    Ok(path)
}

pub fn read_limited(path: &Path, limit: u64) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    std::fs::File::open(path)
        .and_then(|file| file.take(limit + 1).read_to_end(&mut bytes))
        .map_err(|err| err.to_string())?;
    if bytes.len() as u64 > limit {
        return Err(format!("Arquivo excede o limite de {limit} bytes"));
    }
    Ok(bytes)
}

/// Write in the destination directory and replace only after the data is complete.
pub fn write_atomic(path: &Path, data: &[u8]) -> Result<(), String> {
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let parent = path.parent().ok_or("Pasta inválida")?;
    checked_path(
        parent,
        Path::new(path.file_name().ok_or("Arquivo inválido")?),
    )?;
    std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    let name = path
        .file_name()
        .ok_or("Arquivo inválido")?
        .to_string_lossy();
    let temp = parent.join(format!(
        ".{name}.{}.{}.tmp",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    let result = (|| -> std::io::Result<()> {
        let mut file = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp)?;
        file.write_all(data)?;
        file.sync_all()?;
        drop(file);
        std::fs::rename(&temp, path)
    })();
    if let Err(error) = result {
        let _ = std::fs::remove_file(&temp);
        return Err(error.to_string());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn atomic_replacement_and_bounded_reads() {
        let root = std::env::temp_dir().join(format!("exodus-files-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let file = root.join("script.lua");
        write_atomic(&file, b"old").unwrap();
        write_atomic(&file, b"new value").unwrap();
        assert_eq!(read_limited(&file, 9).unwrap(), b"new value");
        assert!(read_limited(&file, 8).is_err());
        assert!(checked_path(&root, Path::new("../escape.lua")).is_err());
        assert_eq!(std::fs::read_dir(&root).unwrap().count(), 1);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn rejects_symbolic_links_at_every_data_component() {
        let root = std::env::temp_dir().join(format!("exodus-file-links-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        std::fs::create_dir(root.join("outside")).unwrap();
        std::os::unix::fs::symlink(root.join("outside"), root.join("scripts")).unwrap();
        assert!(checked_path(&root, Path::new("scripts/test.lua")).is_err());
        assert!(write_atomic(&root.join("scripts/test.lua"), b"bad").is_err());
        assert!(!root.join("outside/test.lua").exists());
        std::fs::remove_dir_all(root).unwrap();
    }
}
