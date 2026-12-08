use std::process::Command;
use std::sync::Mutex;

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use keyring::Entry;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::network::NetworkStatus;

/* ============================== Native session ============================== */

const CALLBACK_SCHEME: &str = "com.notegic.desktop";
#[cfg(feature = "cross-platform-e2e")]
const SERVICE: &str = "com.notegic.desktop.e2e";
#[cfg(not(feature = "cross-platform-e2e"))]
const SERVICE: &str = "com.notegic.desktop";
const CALLBACK: &str = "com.notegic.desktop:/callback";
const REFRESH_ACCOUNT: &str = "native-refresh";
const PENDING_ACCOUNT: &str = "native-pending";

#[derive(Serialize, Deserialize)]
struct StoredRefresh {
    refresh_token: String,
    api_base: String,
    #[serde(default)]
    account: Option<Account>,
}

#[derive(Clone, Serialize, Deserialize)]
struct PendingAttempt {
    state: String,
    verifier: String,
    api_base: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct NativeSessionView {
    signed_in: bool,
    offline: bool,
    access_token: String,
    public_id: String,
    name: String,
    display_name: String,
    email: String,
}

#[derive(Deserialize)]
struct Envelope<T> {
    data: Option<T>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreatedRequest {
    request_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExchangedSession {
    access_token: String,
    refresh_token: String,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Account {
    public_id: String,
    name: String,
    display_name: String,
    email: String,
}

pub(crate) struct NativeSession {
    access_token: Mutex<String>,
    account: Mutex<Option<Account>>,
    session_update: tauri::async_runtime::Mutex<()>,
    pending: Mutex<Option<PendingAttempt>>,
    exchange_state: Mutex<Option<String>>,
}

impl NativeSession {
    pub(crate) fn is_callback(url: &str) -> bool {
        url.starts_with(&format!("{CALLBACK_SCHEME}:/callback"))
    }

    pub(crate) fn manage(app: &AppHandle) {
        #[cfg(feature = "local-fake-account-e2e")]
        let pending = None;
        #[cfg(not(feature = "local-fake-account-e2e"))]
        let pending = Entry::new(SERVICE, PENDING_ACCOUNT)
            .and_then(|entry| entry.get_password())
            .ok()
            .and_then(|json| serde_json::from_str(&json).ok());
        app.manage(NativeSession {
            access_token: Mutex::new(String::new()),
            account: Mutex::new(None),
            session_update: tauri::async_runtime::Mutex::new(()),
            pending: Mutex::new(pending),
            exchange_state: Mutex::new(None),
        });
        #[cfg(not(feature = "local-fake-account-e2e"))]
        {
            let handle = app.clone();
            tauri::async_runtime::spawn(async move {
                let session = handle.state::<NativeSession>();
                let _update = session.session_update.lock().await;
                let _ = Self::restore(&handle).await;
            });
        }
    }

    #[cfg(feature = "local-fake-account-e2e")]
    fn fake_view() -> NativeSessionView {
        NativeSessionView {
            signed_in: true,
            offline: false,
            access_token: "notegic-local-fake-e2e-token".to_string(),
            public_id: "00000000-0000-4000-8000-0000000000f1".to_string(),
            name: "fakeuser1".to_string(),
            display_name: "fakeuser1".to_string(),
            email: "fake-account@notegic.test".to_string(),
        }
    }

    fn ensure_dev_callback(app: &AppHandle) -> Result<(), String> {
        #[cfg(all(debug_assertions, target_os = "macos"))]
        {
            let binary = std::env::current_exe().map_err(|error| error.to_string())?;
            let is_bundled = binary
                .parent()
                .is_some_and(|path| path.ends_with("Contents/MacOS"));
            let app_identifier = app.config().identifier.as_str();
            let callback_bundle_identifier = if is_bundled {
                app_identifier.to_string()
            } else {
                format!("{app_identifier}.dev")
            };

            if !is_bundled {
                let directory = app
                    .path()
                    .app_data_dir()
                    .map_err(|error| error.to_string())?;
                std::fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
                #[cfg(feature = "cross-platform-e2e")]
                {
                    let previous_bundle = directory.join("Notegic Callback.app");
                    let _ = Command::new("/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister")
                        .arg("-u").arg(previous_bundle).status();
                }
                let marker = directory.join("dev-callback-binary");
                let binary = binary.display().to_string();
                #[cfg(feature = "cross-platform-e2e")]
                let bundle = directory.join("Notegic E2E Callback.app");
                #[cfg(not(feature = "cross-platform-e2e"))]
                let bundle = directory.join("Notegic Callback.app");
                let info = bundle.join("Contents/Info.plist");
                let registered = std::fs::read_to_string(&marker).ok().as_deref()
                    == Some(binary.as_str())
                    && std::fs::read_to_string(&info)
                        .ok()
                        .is_some_and(|xml| xml.contains(&callback_bundle_identifier));
                if !registered {
                    let script = directory.join("dev-callback.applescript");
                    let source = format!(
                        "on open location thisURL\n\tdo shell script quoted form of \"{}\" & \" \" & quoted form of thisURL & \" >/dev/null 2>&1 &\"\n\tquit\nend open location\n",
                        binary.replace('\\', "\\\\").replace('"', "\\\"")
                    );
                    std::fs::write(&script, source).map_err(|error| error.to_string())?;
                    let compiled = Command::new("osacompile")
                        .arg("-o")
                        .arg(&bundle)
                        .arg(&script)
                        .status()
                        .map_err(|error| error.to_string())?;
                    if !compiled.success() {
                        return Err("Unable to register desktop sign-in callback".to_string());
                    }
                    let configured = Command::new("/usr/libexec/PlistBuddy")
                        .args([
                            "-c",
                            &format!("Add :CFBundleIdentifier string {callback_bundle_identifier}"),
                            "-c",
                            "Add :CFBundleURLTypes array",
                            "-c",
                            "Add :CFBundleURLTypes:0 dict",
                            "-c",
                            "Add :CFBundleURLTypes:0:CFBundleURLName string Notegic Desktop",
                            "-c",
                            "Add :CFBundleURLTypes:0:CFBundleURLSchemes array",
                            "-c",
                            &format!(
                                "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string {CALLBACK_SCHEME}"
                            ),
                        ])
                        .arg(&info)
                        .status()
                        .map_err(|error| error.to_string())?;
                    if !configured.success() {
                        return Err("Unable to configure desktop sign-in callback".to_string());
                    }
                    let converted = Command::new("plutil")
                        .args(["-convert", "xml1"])
                        .arg(&info)
                        .status()
                        .map_err(|error| error.to_string())?;
                    if !converted.success() {
                        return Err("Unable to configure desktop sign-in callback".to_string());
                    }
                    // Discard the old identifier-less AppleScript registration.
                    let _ = Command::new("/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister")
                        .arg("-u").arg(&bundle).status();
                    let registered = Command::new("/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister")
                        .arg("-f").arg(&bundle).status().map_err(|error| error.to_string())?;
                    if !registered.success() {
                        return Err("Unable to register desktop sign-in callback".to_string());
                    }
                    std::fs::write(marker, binary).map_err(|error| error.to_string())?;
                }
            }

            // Route the shared production callback scheme to the app initiating sign-in.
            let selected = Command::new("osascript")
                .args(["-l", "JavaScript", "-e",
                    &format!("ObjC.import('CoreServices'); $.LSSetDefaultHandlerForURLScheme($('{CALLBACK_SCHEME}'), $('{callback_bundle_identifier}'));")])
                .output().map_err(|error| error.to_string())?;
            if !selected.status.success() || String::from_utf8_lossy(&selected.stdout).trim() != "0"
            {
                return Err("Unable to select desktop sign-in callback".to_string());
            }
        }
        #[cfg(not(all(debug_assertions, target_os = "macos")))]
        let _ = app;
        Ok(())
    }

    pub(crate) fn accept_callback(app: &AppHandle, url: &str) {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
        if let Err(error) = Self::accept(app, url) {
            let _ = app.emit("native-auth-error", error);
        }
    }

    async fn start_login(&self, api_base: String, authorize_url: String) -> Result<(), String> {
        let verifier = Self::random_token();
        let challenge = Self::challenge(&verifier);
        let csrf_state = Self::random_token();
        let request_id = Self::create_request(&api_base, &challenge, &csrf_state).await?;
        let pending = PendingAttempt {
            state: csrf_state,
            verifier,
            api_base,
        };
        let json = serde_json::to_string(&pending).map_err(|error| error.to_string())?;
        Entry::new(SERVICE, PENDING_ACCOUNT)
            .map_err(|error| error.to_string())?
            .set_password(&json)
            .map_err(|error| error.to_string())?;
        *self.pending.lock().map_err(|error| error.to_string())? = Some(pending);
        *self
            .exchange_state
            .lock()
            .map_err(|error| error.to_string())? = None;
        let url = format!("{authorize_url}#requestId={request_id}");
        Self::open_browser(&url)
    }

    async fn view(&self) -> Result<NativeSessionView, String> {
        let access_token = self
            .access_token
            .lock()
            .map_err(|error| error.to_string())?
            .clone();
        let account = self
            .account
            .lock()
            .map_err(|error| error.to_string())?
            .clone();
        if access_token.is_empty() {
            return Ok(NativeSessionView {
                signed_in: false,
                offline: account.is_some(),
                ..Self::signed_in(access_token, account)
            });
        }
        Ok(Self::signed_in(access_token, account))
    }

    async fn logout(&self, api_base: String) -> Result<(), String> {
        if let Some(stored) = Self::read_refresh() {
            let _ = Self::post_json(
                &format!("{api_base}/auth/native/revoke"),
                serde_json::json!({ "refreshToken": stored.refresh_token }),
            )
            .await;
        }
        let _ = Entry::new(SERVICE, REFRESH_ACCOUNT).and_then(|entry| entry.delete_credential());
        *self
            .access_token
            .lock()
            .map_err(|error| error.to_string())? = String::new();
        *self.account.lock().map_err(|error| error.to_string())? = None;
        Ok(())
    }

    fn accept(app: &AppHandle, url: &str) -> Result<(), String> {
        let session = app.state::<NativeSession>();
        let (code, state) = Self::parse_callback(url)?;
        let pending = session
            .pending
            .lock()
            .map_err(|error| error.to_string())?
            .clone()
            .ok_or("No desktop sign-in is waiting")?;
        if pending.state != state {
            return Err("Desktop sign-in state does not match".to_string());
        }
        {
            let mut seen = session
                .exchange_state
                .lock()
                .map_err(|error| error.to_string())?;
            if seen.as_deref() == Some(state.as_str()) {
                return Ok(());
            }
            *seen = Some(state);
        }
        let app_handle = app.clone();
        tauri::async_runtime::spawn(async move {
            if let Err(error) = Self::exchange(&app_handle, pending, code).await {
                let _ = app_handle.emit("native-auth-error", error);
            }
        });
        Ok(())
    }

    async fn exchange(
        app: &AppHandle,
        pending: PendingAttempt,
        code: String,
    ) -> Result<(), String> {
        let session = app.state::<NativeSession>();
        let _update = session.session_update.lock().await;
        let tokens = Self::exchange_code(&pending.api_base, &code, &pending.verifier).await?;
        Self::store_refresh(&StoredRefresh {
            refresh_token: tokens.refresh_token.clone(),
            api_base: pending.api_base.clone(),
            account: None,
        })?;
        let account = Self::account(&pending.api_base, &tokens.access_token).await?;
        Self::store_refresh(&StoredRefresh {
            refresh_token: tokens.refresh_token,
            api_base: pending.api_base.clone(),
            account: Some(account.clone()),
        })?;
        *session.account.lock().map_err(|error| error.to_string())? = Some(account.clone());
        *session
            .access_token
            .lock()
            .map_err(|error| error.to_string())? = tokens.access_token.clone();
        *session.pending.lock().map_err(|error| error.to_string())? = None;
        let _ = Entry::new(SERVICE, PENDING_ACCOUNT).and_then(|entry| entry.delete_credential());
        app.emit(
            "native-session",
            Self::signed_in(tokens.access_token, Some(account)),
        )
        .map_err(|error| error.to_string())
    }

    fn parse_callback(url: &str) -> Result<(String, String), String> {
        let Some(query) = url.strip_prefix(&format!("{CALLBACK_SCHEME}:/callback?")) else {
            return Err("Unregistered desktop callback".to_string());
        };
        if query.contains('#') {
            return Err("Unregistered desktop callback".to_string());
        }
        let mut code = None;
        let mut state = None;
        for pair in query.split('&') {
            let Some((key, value)) = pair.split_once('=') else {
                return Err("Unregistered desktop callback".to_string());
            };
            match key {
                "code" if code.is_none() => code = Some(value.to_string()),
                "state" if state.is_none() => state = Some(value.to_string()),
                _ => return Err("Unregistered desktop callback".to_string()),
            }
        }
        Ok((
            code.ok_or("Unregistered desktop callback")?,
            state.ok_or("Unregistered desktop callback")?,
        ))
    }

    fn random_token() -> String {
        let mut bytes = [0u8; 32];
        getrandom::getrandom(&mut bytes).expect("native auth random");
        URL_SAFE_NO_PAD.encode(bytes)
    }

    fn challenge(verifier: &str) -> String {
        let digest = Sha256::digest(verifier.as_bytes());
        URL_SAFE_NO_PAD.encode(digest)
    }

    fn open_browser(url: &str) -> Result<(), String> {
        let mut command = if cfg!(target_os = "windows") {
            let mut command = Command::new("cmd");
            command.args(["/C", "start", "", url]);
            command
        } else if cfg!(target_os = "macos") {
            let mut command = Command::new("open");
            command.arg(url);
            command
        } else {
            let mut command = Command::new("xdg-open");
            command.arg(url);
            command
        };
        command
            .spawn()
            .map(|_| ())
            .map_err(|error| error.to_string())
    }

    async fn create_request(
        api_base: &str,
        challenge: &str,
        state: &str,
    ) -> Result<String, String> {
        let response = Self::post_json(
            &format!("{api_base}/auth/native/requests"),
            serde_json::json!({
                "clientId": "notegic-desktop",
                "codeChallenge": challenge,
                "state": state,
            }),
        )
        .await?;
        let envelope: Envelope<CreatedRequest> =
            response.json().await.map_err(|error| error.to_string())?;
        envelope
            .data
            .map(|data| data.request_id)
            .ok_or("Desktop sign-in request was refused".to_string())
    }

    async fn exchange_code(
        api_base: &str,
        code: &str,
        verifier: &str,
    ) -> Result<ExchangedSession, String> {
        let response = Self::post_json(
            &format!("{api_base}/auth/native/exchange"),
            serde_json::json!({
                "code": code,
                "codeVerifier": verifier,
                "redirectUri": CALLBACK,
            }),
        )
        .await?;
        let envelope: Envelope<ExchangedSession> =
            response.json().await.map_err(|error| error.to_string())?;
        envelope
            .data
            .ok_or("Desktop sign-in exchange was refused".to_string())
    }

    async fn restore(app: &AppHandle) -> Result<(), String> {
        let Some(stored) = Self::read_refresh() else {
            return Ok(());
        };
        let session = app.state::<NativeSession>();
        if NetworkStatus::online() == Some(false) {
            if let Some(account) = stored.account {
                *session.account.lock().map_err(|error| error.to_string())? = Some(account);
                *session
                    .access_token
                    .lock()
                    .map_err(|error| error.to_string())? = String::new();
                app.emit("native-session", session.view().await?)
                    .map_err(|error| error.to_string())?;
            }
            return Ok(());
        }
        let Some(tokens) = Self::refresh(&stored.api_base, &stored.refresh_token).await? else {
            *session
                .access_token
                .lock()
                .map_err(|error| error.to_string())? = String::new();
            *session.account.lock().map_err(|error| error.to_string())? = None;
            app.emit(
                "native-session",
                NativeSessionView {
                    signed_in: false,
                    ..Self::signed_in(String::new(), None)
                },
            )
            .map_err(|error| error.to_string())?;
            return Err("Desktop session ended".to_string());
        };
        let cached = stored.account;
        Self::store_refresh(&StoredRefresh {
            refresh_token: tokens.refresh_token.clone(),
            api_base: stored.api_base.clone(),
            account: cached.clone(),
        })?;
        let account = match cached {
            Some(account) => account,
            None => {
                let account = Self::account(&stored.api_base, &tokens.access_token).await?;
                Self::store_refresh(&StoredRefresh {
                    refresh_token: tokens.refresh_token,
                    api_base: stored.api_base,
                    account: Some(account.clone()),
                })?;
                account
            }
        };
        *session.account.lock().map_err(|error| error.to_string())? = Some(account.clone());
        *session
            .access_token
            .lock()
            .map_err(|error| error.to_string())? = tokens.access_token.clone();
        app.emit(
            "native-session",
            Self::signed_in(tokens.access_token, Some(account)),
        )
        .map_err(|error| error.to_string())
    }

    async fn refresh(
        api_base: &str,
        refresh_token: &str,
    ) -> Result<Option<ExchangedSession>, String> {
        let mut token = refresh_token.to_string();
        for attempt in 0..2 {
            let response = Self::post_json(
                &format!("{api_base}/auth/native/refresh"),
                serde_json::json!({ "refreshToken": token.as_str() }),
            )
            .await?;
            if response.status().is_success() {
                let envelope: Envelope<ExchangedSession> =
                    response.json().await.map_err(|error| error.to_string())?;
                return envelope
                    .data
                    .map(Some)
                    .ok_or("Desktop session refresh was refused".to_string());
            }
            if !matches!(response.status().as_u16(), 401 | 403) {
                return Err("Unable to refresh desktop session".to_string());
            }
            if attempt == 0 {
                if let Some(stored) = Self::read_refresh()
                    .filter(|stored| stored.api_base == api_base && stored.refresh_token != token)
                {
                    token = stored.refresh_token;
                    continue;
                }
            }
            return Ok(None);
        }
        Ok(None)
    }

    fn signed_in(access_token: String, account: Option<Account>) -> NativeSessionView {
        let (public_id, name, display_name, email) = match account {
            Some(account) => (
                account.public_id,
                account.name,
                account.display_name,
                account.email,
            ),
            None => (String::new(), String::new(), String::new(), String::new()),
        };
        NativeSessionView {
            signed_in: true,
            offline: false,
            access_token,
            public_id,
            name,
            display_name,
            email,
        }
    }

    async fn account(api_base: &str, access_token: &str) -> Result<Account, String> {
        let response = reqwest::Client::builder()
            .user_agent("NotegicDesktop/0.1")
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .map_err(|error| error.to_string())?
            .get(format!("{api_base}/users/me"))
            .header("authorization", format!("Bearer {access_token}"))
            .send()
            .await
            .map_err(|error| error.to_string())?;
        let envelope: Envelope<Account> =
            response.json().await.map_err(|error| error.to_string())?;
        envelope.data.ok_or("Account was refused".to_string())
    }

    async fn post_json(url: &str, body: serde_json::Value) -> Result<reqwest::Response, String> {
        reqwest::Client::builder()
            .user_agent("NotegicDesktop/0.1")
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .map_err(|error| error.to_string())?
            .post(url)
            .header("content-type", "application/json")
            .header("cache-control", "no-store")
            .json(&body)
            .send()
            .await
            .map_err(|error| error.to_string())
    }

    fn store_refresh(stored: &StoredRefresh) -> Result<(), String> {
        let json = serde_json::to_string(stored).map_err(|error| error.to_string())?;
        Entry::new(SERVICE, REFRESH_ACCOUNT)
            .map_err(|error| error.to_string())?
            .set_password(&json)
            .map_err(|error| error.to_string())
    }

    fn read_refresh() -> Option<StoredRefresh> {
        let json = Entry::new(SERVICE, REFRESH_ACCOUNT)
            .and_then(|entry| entry.get_password())
            .ok()?;
        serde_json::from_str(&json).ok()
    }
}

/* ============================== Commands ============================== */

#[tauri::command]
pub async fn start_native_login(
    app: AppHandle,
    state: State<'_, NativeSession>,
    api_base: String,
    authorize_url: String,
) -> Result<(), String> {
    NativeSession::ensure_dev_callback(&app)?;
    state.start_login(api_base, authorize_url).await
}

#[tauri::command]
pub async fn native_session(
    app: AppHandle,
    state: State<'_, NativeSession>,
    expired_access_token: Option<String>,
) -> Result<NativeSessionView, String> {
    #[cfg(feature = "local-fake-account-e2e")]
    {
        let _ = (app, state, expired_access_token);
        return Ok(NativeSession::fake_view());
    }

    #[cfg(not(feature = "local-fake-account-e2e"))]
    {
        if expired_access_token.is_none() {
            let Ok(update) = state.session_update.try_lock() else {
                return state.view().await;
            };
            let view = state.view().await?;
            if view.offline && NetworkStatus::online() != Some(false) {
                drop(update);
                let handle = app.clone();
                tauri::async_runtime::spawn(async move {
                    let session = handle.state::<NativeSession>();
                    let _update = session.session_update.lock().await;
                    if session.view().await.is_ok_and(|view| view.offline)
                        && NetworkStatus::online() != Some(false)
                    {
                        let _ = NativeSession::restore(&handle).await;
                    }
                });
            }

            return Ok(view);
        }

        let _update = state.session_update.lock().await;
        if let Some(expired) = expired_access_token {
            let current = state
                .access_token
                .lock()
                .map_err(|error| error.to_string())?
                .clone();
            if expired.is_empty() || current != expired {
                return Err("Desktop session changed".to_string());
            }
            NativeSession::restore(&app).await?;
        }
        state.view().await
    }
}

#[tauri::command]
pub async fn logout_native(
    state: State<'_, NativeSession>,
    api_base: String,
) -> Result<(), String> {
    let _update = state.session_update.lock().await;
    state.logout(api_base).await
}

/* ============================== Tests ============================== */

#[cfg(test)]
mod tests {
    use super::NativeSession;

    #[test]
    fn offline_identity_never_supplies_a_remote_access_token() {
        let stored: super::StoredRefresh = serde_json::from_value(serde_json::json!({
            "refresh_token": "refresh-fixture",
            "api_base": "https://example.invalid/v1",
            "account": {"publicId":"owner-fixture","name":"owner","displayName":"Owner","email":"fixture@example.invalid"}
        })).unwrap();
        let session = NativeSession {
            access_token: std::sync::Mutex::new(String::new()),
            account: std::sync::Mutex::new(stored.account),
            session_update: tauri::async_runtime::Mutex::new(()),
            pending: std::sync::Mutex::new(None),
            exchange_state: std::sync::Mutex::new(None),
        };
        let view = tauri::async_runtime::block_on(session.view()).unwrap();
        assert!(!view.signed_in);
        assert!(view.offline);
        assert_eq!(view.public_id, "owner-fixture");
        assert!(view.access_token.is_empty());
        *session.account.lock().unwrap() = None;
        let signed_out = tauri::async_runtime::block_on(session.view()).unwrap();
        assert!(!signed_out.signed_in && !signed_out.offline);
        assert!(signed_out.public_id.is_empty());
    }

    #[test]
    fn legacy_refresh_entries_do_not_invent_an_offline_account() {
        let stored: super::StoredRefresh = serde_json::from_value(serde_json::json!({
            "refresh_token": "legacy-fixture", "api_base": "https://example.invalid/v1"
        }))
        .unwrap();
        assert!(stored.account.is_none());
    }

    #[test]
    fn session_reads_keep_the_cached_account_without_a_network_request() {
        let session = NativeSession {
            access_token: std::sync::Mutex::new("expired-access-fixture".to_string()),
            account: std::sync::Mutex::new(Some(super::Account {
                public_id: "owner-fixture".to_string(),
                name: "fixture".to_string(),
                display_name: "Fixture".to_string(),
                email: "fixture@example.invalid".to_string(),
            })),
            session_update: tauri::async_runtime::Mutex::new(()),
            pending: std::sync::Mutex::new(None),
            exchange_state: std::sync::Mutex::new(None),
        };
        let view = tauri::async_runtime::block_on(session.view()).unwrap();
        assert!(view.signed_in);
        assert_eq!(view.public_id, "owner-fixture");
        assert_eq!(view.access_token, "expired-access-fixture");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn credentials_use_the_native_keychain_backend() {
        let entry = keyring::Entry::new("com.notegic.desktop.test", "backend").unwrap();
        assert!(entry
            .get_credential()
            .downcast_ref::<keyring::macos::MacCredential>()
            .is_some());
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn credentials_survive_a_new_keychain_entry() {
        let account = format!(
            "fixture-{}-{}",
            std::process::id(),
            NativeSession::random_token()
        );
        let entry = keyring::Entry::new("com.notegic.desktop.test", &account).unwrap();
        entry.set_password("notegic-test-fixture").unwrap();
        let restored = keyring::Entry::new("com.notegic.desktop.test", &account)
            .unwrap()
            .get_password();
        entry.delete_credential().unwrap();
        assert_eq!(restored.unwrap(), "notegic-test-fixture");
    }

    #[test]
    fn verifier_is_43_url_safe_characters() {
        let token = NativeSession::random_token();
        assert_eq!(token.len(), 43);
        assert!(token
            .chars()
            .all(|char| char.is_ascii_alphanumeric() || char == '-' || char == '_'));
        assert_eq!(NativeSession::challenge(&token).len(), 43);
    }

    #[test]
    fn callback_accepts_only_code_and_state() {
        assert_eq!(
            NativeSession::parse_callback("com.notegic.desktop:/callback?code=one&state=two")
                .unwrap(),
            ("one".to_string(), "two".to_string())
        );
        assert!(
            NativeSession::parse_callback("https://example.test/callback?code=one&state=two")
                .is_err()
        );
        assert!(NativeSession::parse_callback(
            "com.notegic.desktop:/callback?code=one&state=two&extra=3"
        )
        .is_err());
    }
}
