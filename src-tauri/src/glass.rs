//! macOS 26 Liquid Glass inside the web view.
//!
//! WebKit draws the system's own glass material for elements styled with
//! `-apple-visual-effect: -apple-system-glass-material`, but only in web views
//! that opted into the system appearance (a private WKWebView switch). The UI
//! turns it on here, then checks `CSS.supports(...)` before using it.

/// Turns the system appearance (and with it the native glass material) on or
/// off for the main window. False when this macOS or WebKit can't do it.
#[tauri::command]
pub async fn glass_enable(app: tauri::AppHandle, on: bool) -> bool {
    imp::enable(app, on).await
}

/// `LP_UI_SHOT`: CI runs the app with it to walk through views for screenshots.
#[tauri::command]
pub fn ui_shot() -> Option<String> {
    std::env::var("LP_UI_SHOT").ok().filter(|s| !s.is_empty())
}

/// Prints a line for the CI screenshot run (nothing otherwise).
#[tauri::command]
pub fn ui_log(line: String) {
    if ui_shot().is_some() {
        println!("[ui] {line}");
    }
}

#[cfg(target_os = "macos")]
mod imp {
    use objc2::runtime::{AnyObject, Bool};
    use objc2::{msg_send, sel};
    use objc2_foundation::NSProcessInfo;
    use tauri::Manager;

    /// Liquid Glass arrived with macOS 26.
    fn has_liquid_glass() -> bool {
        NSProcessInfo::processInfo().operatingSystemVersion().majorVersion >= 26
    }

    /// `-[WKWebView _setUseSystemAppearance:]`, when this WebKit has it.
    ///
    /// # Safety
    /// `view` is a live WKWebView, used on the main thread.
    unsafe fn set_system_appearance(view: *mut AnyObject, on: bool) -> bool {
        let Some(view) = view.as_ref() else {
            return false;
        };
        let known: bool = msg_send![view, respondsToSelector: sel!(_setUseSystemAppearance:)];
        if known {
            let _: () = msg_send![view, _setUseSystemAppearance: Bool::new(on)];
        }
        known
    }

    pub async fn enable(app: tauri::AppHandle, on: bool) -> bool {
        if !has_liquid_glass() {
            return false;
        }
        let Some(window) = app.get_webview_window("main") else {
            return false;
        };
        let (tx, rx) = tokio::sync::oneshot::channel();
        // Runs on the main thread.
        let sent = window.with_webview(move |webview| {
            let ok = unsafe { set_system_appearance(webview.inner() as *mut AnyObject, on) };
            let _ = tx.send(ok);
        });
        sent.is_ok() && rx.await.unwrap_or(false)
    }
}

#[cfg(not(target_os = "macos"))]
mod imp {
    pub async fn enable(_app: tauri::AppHandle, _on: bool) -> bool {
        false
    }
}
