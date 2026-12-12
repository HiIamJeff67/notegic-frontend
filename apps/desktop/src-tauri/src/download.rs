use std::fs::OpenOptions;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

/* ============================== Download ============================== */

// The webview cannot save a Blob download, so Rust writes the file into the
// Downloads directory without replacing an existing file.
struct Download;

impl Download {
    fn save(directory: &Path, file_name: &str, contents: &[u8]) -> Result<PathBuf, String> {
        if file_name.is_empty() || file_name.starts_with('.') || file_name.contains(['/', '\\']) {
            return Err("Invalid download file name".into());
        }
        let (stem, extension) = file_name
            .rsplit_once('.')
            .map(|(stem, extension)| (stem, format!(".{extension}")))
            .unwrap_or((file_name, String::new()));
        let mut path = directory.join(file_name);
        for counter in 1.. {
            match OpenOptions::new().write(true).create_new(true).open(&path) {
                Ok(mut file) => {
                    file.write_all(contents)
                        .map_err(|error| error.to_string())?;
                    return Ok(path);
                }
                Err(error) if error.kind() == ErrorKind::AlreadyExists => {
                    path = directory.join(format!("{stem} ({counter}){extension}"));
                }
                Err(error) => return Err(error.to_string()),
            }
        }
        unreachable!()
    }
}

/* ============================== Commands ============================== */

#[tauri::command]
pub fn save_download(
    app: AppHandle,
    file_name: String,
    contents: String,
) -> Result<String, String> {
    let directory = app
        .path()
        .download_dir()
        .map_err(|error| error.to_string())?;
    Download::save(&directory, &file_name, contents.as_bytes())
        .map(|path| path.to_string_lossy().into_owned())
}

/* ============================== Tests ============================== */

#[cfg(test)]
mod tests {
    use super::Download;

    #[test]
    fn saves_without_replacing_an_existing_file() {
        let directory =
            std::env::temp_dir().join(format!("notegic-download-{}", std::process::id()));
        std::fs::create_dir_all(&directory).unwrap();

        let first = Download::save(&directory, "export.json", b"first").unwrap();
        let second = Download::save(&directory, "export.json", b"second").unwrap();

        assert_eq!(first, directory.join("export.json"));
        assert_eq!(second, directory.join("export (1).json"));
        assert_eq!(std::fs::read(&first).unwrap(), b"first");
        assert_eq!(std::fs::read(&second).unwrap(), b"second");
        std::fs::remove_dir_all(&directory).unwrap();
    }

    #[test]
    fn rejects_a_path_outside_the_directory() {
        let directory = std::env::temp_dir();

        assert!(Download::save(&directory, "../export.json", b"").is_err());
        assert!(Download::save(&directory, ".hidden", b"").is_err());
    }
}
