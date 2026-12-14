# Companion for Android

This private, sideloaded client loads the existing website. Deploying a new web build updates the UI on reload. No web bundle is packaged in the APK. The native layer handles pinch zoom, file selection, reply notifications and calls from a trusted Android app.

## Build and install

Use JDK 17, Android SDK 36 and Gradle 8.13. Set ANDROID_HOME and run `gradle -p android testDebugUnitTest assembleDebug assembleRelease` from the web directory. Debug builds use the Android debug key. Sign the unsigned release APK locally with Android SDK apksigner using the same release certificate as the calling app. Keep signing material outside the checkout. Verify the signer with apksigner before sideloading. A debug install must be removed before switching to the release certificate.

Enter the server origin on first launch, then use the usual web login. HTTPS is supported everywhere, HTTP only for a Tailscale IPv4 address or localhost development tunnel. Use a current Android System WebView. Back at the root opens reload, server selection and exit. It also shows notification status.

[Android emulator screenshot with a simulated, disconnected session](emulator.png)

## Optional notifications

Use an Android device with Google Play services. Register `app.companion.mobile` in Firebase and enable the Cloud Messaging API. In the server's private COMPANION_HOME place the downloaded Android client configuration as `google-services.json` and an FCM service account key as `android-fcm.json`. Restrict both files to the service owner. The service account may belong to a different project. Grant it Firebase Cloud Messaging API Admin in the Android app project. Do not put either export in the app or the repository.

Reload after signing in and allow notifications. The last registered phone receives notifications. A result that remains unread for 2.5 seconds triggers an FCM data message with the session ID only. The phone retrieves the session title and up to five visible characters from the latest reply directly from the signed-in server. If this fails, a generic alert is shown. Lock screen and paired device settings affect who can see this text. Tapping the notification opens that session. Delivery is best effort. Reopen or reload to retry registration. When switching Firebase projects, clear app data first and remove the previous server's device registration with the server stopped. Existing servers need the new routes for notifications and chat reading.

## Phone integration for wearable clients

A glasses web app cannot access Android Binder directly. Use a trusted Android host for the glasses, speech recognition and speech output. The host must have the same signing certificate, declare the signature permission and make the package visible.

```xml
<uses-permission android:name="app.companion.mobile.CHAT" />
<queries><package android:name="app.companion.mobile" /></queries>
```

Call the provider on a worker thread. The response bundle has either a JSON string under `json` or an `error` string. The provider reuses the authenticated Companion cookie. It has no listening port. Never relay arbitrary provider calls from a web page.

```kotlin
val uri = Uri.parse("content://app.companion.mobile.chat")
val sessions = contentResolver.call(uri, "sessions", null, null)
val chat = contentResolver.call(uri, "read", sessionId, null)
// Read the session name and transcript back to the wearer before sending.
if (wearerConfirmed) {
    val args = Bundle().apply {
        putString("text", transcript)
        putBoolean("confirmed", true)
    }
    val result = contentResolver.call(uri, "reply", sessionId, args)
}
```

* `sessions` returns up to 100 unarchived sessions, unread first, then newest. Each entry includes id, name, backend, busy, unread and createdAt.
* `read` returns up to 12 recent user and assistant texts in chronological order, capped at 2,000 characters each. It leaves the unread flag unchanged.
* `reply` accepts up to 2,000 characters and returns delivery `sent` or `queued`. Confirm the destination and dictation, especially when busy. A reply can steer a running turn or resume a stopped CLI. Never retry an ambiguous delivery automatically.
* Errors are `login`, `invalid_request` and `unavailable`. Handle a missing provider and permission failures separately.

No tools, approvals, raw credentials or administrative endpoints are exposed through this interface. The caller is trusted to obtain voice confirmation. The boolean flag alone cannot establish consent.
