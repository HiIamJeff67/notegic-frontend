use std::io::{BufRead, BufReader};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;

use tauri::State;

/* ============================== Sidecar ============================== */

#[derive(serde::Serialize)]
pub(crate) struct Session {
    token: String,
    port: u16,
}

pub(crate) struct Sidecar {
    token: String,
    port: u16,
    child: Mutex<Option<Child>>,
}

impl Sidecar {
    pub(crate) fn start(database_path: &str) -> Self {
        let mut bytes = [0u8; 32];
        getrandom::getrandom(&mut bytes).expect("sidecar token");
        let token: String = bytes.iter().map(|byte| format!("{byte:02x}")).collect();
        let port = {
            let listener = std::net::TcpListener::bind("127.0.0.1:0").expect("sidecar port");
            listener.local_addr().expect("sidecar port").port()
        };
        let child = Self::spawn(&token, port, database_path);
        Self {
            token,
            port,
            child: Mutex::new(Some(child)),
        }
    }

    pub(crate) fn stop(&self) {
        if let Some(mut child) = self.child.lock().expect("sidecar").take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    fn spawn(token: &str, port: u16, database_path: &str) -> Child {
        let driver =
            std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../sidecars/driver");
        let server = driver.join("server.ts");
        let node = std::env::var_os("NODE")
            .or_else(|| option_env!("NODE").map(std::ffi::OsString::from))
            .unwrap_or_else(|| "node".into());
        let mut child = Command::new(node)
            .current_dir(&driver)
            .arg("--import")
            .arg("tsx")
            .arg(&server)
            .env("NOTEGIC_SIDECAR_TOKEN", token)
            .env("NOTEGIC_SIDECAR_PORT", port.to_string())
            .env("NOTEGIC_LOCAL_DATABASE_PATH", database_path)
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit())
            .spawn()
            .expect("sidecar");
        let stdout = child.stdout.take().expect("sidecar stdout");
        let mut line = String::new();
        BufReader::new(stdout)
            .read_line(&mut line)
            .expect("sidecar port");
        if !line.starts_with("port ") {
            let _ = child.kill();
            panic!("sidecar did not report a port: {line}");
        }
        child
    }
}

/* ============================== Commands ============================== */

#[tauri::command]
pub fn sidecar_session(state: State<Sidecar>) -> Session {
    Session {
        token: state.token.clone(),
        port: state.port,
    }
}

/* ============================== Tests ============================== */

#[cfg(test)]
mod tests {
    use super::Sidecar;
    use std::net::{SocketAddr, TcpStream};
    use std::time::{Duration, SystemTime, UNIX_EPOCH};

    #[test]
    fn stop_waits_for_the_database_process_and_releases_its_port() {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let directory =
            std::env::temp_dir().join(format!("notegic-sidecar-{}-{stamp}", std::process::id()));
        std::fs::create_dir_all(&directory).unwrap();
        let database = directory.join("notegic.sqlite");
        let sidecar = Sidecar::start(database.to_str().unwrap());
        let address: SocketAddr = format!("127.0.0.1:{}", sidecar.port).parse().unwrap();
        assert!(TcpStream::connect_timeout(&address, Duration::from_secs(1)).is_ok());
        sidecar.stop();
        assert!(TcpStream::connect_timeout(&address, Duration::from_secs(1)).is_err());
        sidecar.stop();
        std::fs::remove_dir_all(directory).unwrap();
    }
}
