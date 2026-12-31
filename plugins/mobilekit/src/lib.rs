//! Native helpers for FitTogether's screens (Kotlin on Android, Swift on iOS).
//!
//! Commands (call from JS with `invoke('plugin:mobilekit|<name>', args)`):
//! - `get_layout` -> `{ top, bottom, banner }` in CSS px; also sent as the `layout` event
//! - `set_system_bars { dark }`, `keep_awake { on }`, `device_info`, `request_review`, `open_settings`
//! - `share_text { text, title }`: the system share sheet (invite links)
//! - `open_url { url }`: an https page in the phone's browser (recommended products)
//! - `auth_session { url, scheme }` -> `{ url }`: sign-in page in an in-app browser that
//!   returns to the app (ASWebAuthenticationSession on iOS, a Custom Tab on Android)
//! - `apple_sign_in { nonce }` -> `{ idToken, givenName, familyName }` (iOS only)
//! - `steps_today` -> `{ steps, available }`: the phone's step count for today
//! - `billing_products { ids }`, `billing_purchase { id }`, `billing_restore`: the Pro subscription
//!
//! On desktop the commands are not available; the frontend only calls them on mobile.

use tauri::{
    plugin::{Builder, TauriPlugin},
    Runtime,
};

mod error;
pub use error::{Error, Result};

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_mobilekit);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("mobilekit")
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            _api.register_android_plugin("com.anuragstpl.mobilekit", "MobileKitPlugin")?;
            #[cfg(target_os = "ios")]
            _api.register_ios_plugin(init_plugin_mobilekit)?;
            Ok(())
        })
        .build()
}
