#![windows_subsystem = "windows"]
use std::{env, path::PathBuf, process::Command};

fn main() -> std::io::Result<()> {
    let url = env!("WOW_URL");
    let host = url.strip_prefix("https://").unwrap_or("").trim_end_matches('/');
    if !host.contains('.') || !host.bytes().all(|c| c.is_ascii_alphanumeric() || b".-".contains(&c)) {
        return Err(std::io::Error::new(std::io::ErrorKind::InvalidInput, "WOW_URL inválida"));
    }
    for root in ["ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"] {
        if let Some(dir) = env::var_os(root) {
            for exe in [r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe"] {
                let path = PathBuf::from(&dir).join(exe);
                if path.is_file() {
                    Command::new(path).arg(format!("--app={url}")).spawn()?;
                    return Ok(());
                }
            }
        }
    }
    Command::new("explorer.exe").arg(url).spawn()?;
    Ok(())
}
