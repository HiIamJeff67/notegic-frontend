mod download;
mod native_auth;
mod network;
mod sidecar;

use tauri::{Manager, RunEvent};

use native_auth::NativeSession;
use sidecar::Sidecar;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_websocket::init())
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            for argument in argv {
                if NativeSession::is_callback(&argument) {
                    NativeSession::accept_callback(app, &argument);
                }
            }
        }));
    #[cfg(feature = "cross-platform-e2e")]
    let builder = builder
        .plugin(tauri_plugin_wdio::init())
        .plugin(tauri_plugin_wdio_webdriver::init());

    builder
        .invoke_handler(tauri::generate_handler![
            sidecar::sidecar_session,
            network::network_status,
            native_auth::start_native_login,
            native_auth::native_session,
            native_auth::logout_native,
            download::save_download
        ])
        .setup(|app| {
            NativeSession::manage(app.handle());
            let handle = app.handle().clone();
            use tauri_plugin_deep_link::DeepLinkExt;
            let _ = app.deep_link().on_open_url(move |event| {
                for url in event.urls() {
                    NativeSession::accept_callback(&handle, url.as_str());
                }
            });
            if let Ok(Some(urls)) = app.deep_link().get_current() {
                for url in urls {
                    NativeSession::accept_callback(app.handle(), url.as_str());
                }
            }
            #[cfg(all(debug_assertions, target_os = "macos"))]
            for argument in std::env::args().skip(1) {
                if NativeSession::is_callback(&argument) {
                    NativeSession::accept_callback(app.handle(), &argument);
                }
            }
            let directory = app.path().app_data_dir().expect("app data directory");
            std::fs::create_dir_all(&directory).expect("app data directory");
            #[cfg(feature = "local-fake-account-e2e")]
            let database_path = std::env::var("NOTEGIC_E2E_DATABASE_PATH")
                .map(std::path::PathBuf::from)
                .unwrap_or_else(|_| directory.join("notegic.sqlite"));
            #[cfg(not(feature = "local-fake-account-e2e"))]
            let database_path = directory.join("notegic.sqlite");
            if let Some(parent) = database_path.parent() {
                std::fs::create_dir_all(parent).expect("database directory");
            }
            app.manage(Sidecar::start(
                database_path.to_str().expect("database path"),
            ));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                if let Some(sidecar) = app.try_state::<Sidecar>() {
                    sidecar.stop();
                }
            }
        });
}
