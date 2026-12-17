# Companion for Android

This private, sideloaded client loads the existing website. Deploying a new web build updates the UI on reload. No web bundle is packaged in the APK. The native layer handles pinch zoom, file selection, reply notifications and calls from a trusted Android app.

## Build and install

Use JDK 17, Android SDK 36 and Gradle 8.13. Set ANDROID_HOME and run `gradle -p android testDebugUnitTest assembleDebug assembleRelease` from the web directory. Debug builds use the Android debug key. Sign the unsigned release APK locally with Android SDK apksigner using the same release certificate as the calling app. Keep signing material outside the checkout. Verify the signer with apksigner before sideloading. A debug install must be removed before switching to the release certificate.

Enter the server origin on first launch, then use the usual web login. HTTPS is supported everywhere, HTTP only for a Tailscale IPv4 address or localhost development tunnel. Use a current Android System WebView. Back at the root opens reload, server selection and exit. It also shows notification status.

[Android emulator screenshot with a simulated, disconnected session](emulator.png)

## Optional notifications

Use an Android device with Google Play services. Register `app.companion.mobile` in Firebase and enable the Cloud Messaging API. In the server's private COMPANION_HOME place the downloaded Android client configuration as `google-services.json` and an FCM service account key as `android-fcm.json`. Restrict both files to the service owner. The service account may belong to a different project. Grant it Firebase Cloud Messaging API Admin in the Android app project. Do not put either export in the app or the repository.

Reload after signing in and allow notifications. The last registered phone receives notifications. A result that remains unread for 2.5 seconds triggers an FCM data message with the session ID only. The phone retrieves the session title and the first paragraph of the latest reply directly from the signed-in server. The compact alert shows up to 15 words and expanding it shows up to 500 visible characters. On older servers the phone also requests the compact recent chat, using only the final assistant reply when it matches the notification prefix. If this fails, a generic alert is shown. Lock screen and paired device settings affect who can see this text. Tapping the notification opens that session. Delivery is best effort. Reopen or reload to retry registration. When switching Firebase projects, clear app data first and remove the previous server's device registration with the server stopped. Existing servers need the new routes for notifications and chat reading.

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

## Meta Ray-Ban Display beta

The same APK contains Meta Wearables DAT 1.1.1. The phone works independently of Meta AI. Configure the Android package and release signing certificate in Wearables Developer Center. Enable Display, Inputs, Speech, Camera and optionally Voice Invocations on the Beta channel. These experimental capabilities require a supported device, firmware, tester account and Meta AI app. Supply COMPANION_DAT_ID and COMPANION_DAT_CLIENT in the build environment for Beta. The client values are visible in the manifest of a distributed APK. Keep signing keys and server credentials separate. With neither variable, local builds use the SDK development placeholders.

1. Sign in to your server, then press Back from the root of Companion and choose **Occhiali Meta**.
2. Select **Collega Meta AI**, grant Nearby Devices access and complete registration. Grant speech and camera individually for the features you want.
3. Choose **Apri sessioni**. Tap a new notification to open the corresponding conversation on the phone. Choose **Occhiali** on the notification to open it on the glasses instead. A mirrored alert on the glasses may only show a preview. Active drafts are protected against switching conversations. Voice launch requires approval from Meta. Its transient launcher runs separately from the phone task. The phone settings show the time and source of the last voice request in this process. Android indicates a launcher intent and Meta indicates a DAT callback. Acceptance means Android accepted a service request, not that the lens finished connecting. A launcher web app is separate from the Android package.
4. Home shows counts for **Da leggere**, **Preferiti** and **Domini**. Swipe vertically and select a collection to open its carousel. An unread favorite belongs to both collections. Swipe left on a session and select the star to add or remove a favorite. In fast mode, list actions use compact icons beside their labels. A filled icon marks the current selection. The phone also offers **Occhiali Meta** → **Gestisci preferiti** for the selected server. Swipe right to highlight **Indietro**, then pinch to return one level. Horizontal gestures move between buttons without wrapping. To restore immediate back navigation, enable **Swipe a destra per tornare subito indietro** in the phone settings. The system can consume the middle pinch and exit before delivering Back. Swipe right on Home to reach **Esci**.
5. With **Modalità rapida** and **Scorrimento nativo Meta** on by default, the glasses wrap and scroll whole paragraphs locally. The latest message opens first. Select the title to return to the list or scroll down to **Rispondi**, **Leggi**, **Indietro** and **Messaggi precedenti**. The large action tiles follow the text and use the native focus highlight. Select **Ultimo messaggio** to return from history. Native scrolling sends no events back to the phone, so reading has a ten minute timeout. The CPU lock still expires after about three minutes.
6. To restore manual paging, turn off **Scorrimento nativo Meta** under **Occhiali Meta** and reopen the display. Paged reading shows up to nine lines in fast mode and eleven in the full color layout. Swipe vertically by two lines or horizontally by a page. Select to show **Rispondi**, then swipe right for the list or left for **Leggi**. Disable **Modalità rapida** for full color. Review the draft before sending. **Leggi** uses Android text to speech on the current audio output. The phone prepares an Italian reading copy locally. Lists get pauses, links use their labels, decorative emoji are removed and fenced code blocks are announced without reading their contents. Versions, percentages and common units use spoken forms. The chat and draft stay unchanged. **Chiudi** leaves the conversation without stopping the agent.
7. Choose **Rispondi** to dictate, **Fine** to review and **Invia** to submit. In fast mode, the filled icon above the label marks the selected action during dictation and review. After one minute without new speech results the draft moves to review. The counter shows visible lines. Use **Continua** to append speech without clearing the draft, **Rifai** to start over or **Cancella** during dictation. A transcript alone never sends. Attachments require at most 2,000 characters. Back gestures are device-dependent. A disconnected session discards unsent drafts.
8. In review, use **Allega** to capture a photo, a five-second silent video, or select a JPEG, PNG or MP4 in the Android file picker. For the latter, bring Companion to the foreground from its ongoing notification. Files must be available on the phone and at most 10 MiB. Check the destination and file before confirming. Video is delivered as an attachment, and model support varies.

A server with the media route is required for attachments. Delivery errors can mean the server accepted a message before the connection dropped. Check the conversation before retrying. Background display use is limited to an active connected-device service with a stop action and an inactivity timeout.

### Optional grid icon

Run the launcher as a dedicated process with Bun from the web directory. Configure DISPLAY_ORIGIN with the external HTTPS origin, DISPLAY_PORT with a free local port, and COMPANION_HOME with the same private configuration directory used by the server. Start it with `bun server/display-launcher.ts`. Route a dedicated HTTPS hostname to this loopback listener only. Keep the Companion API private. The launcher exposes a static page, script, icon, wearable manifest, pairing and wake operations. It cannot retrieve chat contents.

Install the launcher's HTTPS URL as a Meta Web App. In the phone app choose **Abbina icona in griglia** and enter the eight digits on the glasses. The code expires after five minutes or five incorrect guesses. Pairing again or selecting **Disattiva icona in griglia** revokes the existing browser credential. A paired browser can ask the phone to open the session list once every ten seconds. Firebase delivery is best effort. If background launch is restricted, use the phone notification.

[Pairing screen](display-pair.png) · [MockDevice review on Android](display-review.png)
