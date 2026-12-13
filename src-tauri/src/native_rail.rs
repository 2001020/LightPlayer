//! macOS 26: the folded sidebar's views as a native SwiftUI control
//! (native/Rail.swift), laid over the web view where the page's own pill is.
//!
//! WebKit's glass covers page content but cannot bend it, so the system's
//! tab-bar lens is only had natively. The page sends where its pill is and
//! what is open; a choice made on the native pill comes back to the page as
//! the `native-rail` event with the item's index. Elsewhere the page keeps
//! its own pill: `native_rail_available` is false.

/// True where the native pill can be drawn (macOS 26 and later).
#[tauri::command]
pub fn native_rail_available() -> bool {
    imp::available()
}

/// The page's pill, as JSON (see `RailState` in native/Rail.swift).
#[tauri::command]
pub fn native_rail_update(app: tauri::AppHandle, state: String) {
    imp::update(app, state)
}

#[cfg(target_os = "macos")]
mod imp {
    use std::ffi::{c_char, c_void, CString};
    use std::sync::OnceLock;
    use tauri::{Emitter, Manager};

    extern "C" {
        fn lp_rail_available() -> bool;
        fn lp_rail_on_select(select: Option<extern "C" fn(i32)>);
        fn lp_rail_update(webview: *mut c_void, json: *const c_char);
    }

    static APP: OnceLock<tauri::AppHandle> = OnceLock::new();

    extern "C" fn on_select(index: i32) {
        if let Some(app) = APP.get() {
            let _ = app.emit_to("main", "native-rail", index);
        }
    }

    pub fn available() -> bool {
        unsafe { lp_rail_available() }
    }

    pub fn update(app: tauri::AppHandle, state: String) {
        if !available() {
            return;
        }
        let Some(window) = app.get_webview_window("main") else {
            return;
        };
        let first = APP.set(app.clone()).is_ok();
        let Ok(json) = CString::new(state) else {
            return;
        };
        // Runs on the main thread, with the window's WKWebView.
        let _ = window.with_webview(move |webview| unsafe {
            if first {
                lp_rail_on_select(Some(on_select));
            }
            lp_rail_update(webview.inner() as *mut c_void, json.as_ptr());
        });
    }
}

#[cfg(not(target_os = "macos"))]
mod imp {
    pub fn available() -> bool {
        false
    }

    pub fn update(_app: tauri::AppHandle, _state: String) {}
}
