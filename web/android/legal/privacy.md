# Companion privacy policy

Effective 14 December 2026

Companion is a self-hosted tool for working with coding agents. You choose the server. Its operator controls access to sessions, logs, backups and connected services. The Android download has no preconfigured server.

## Information used

* Android stores the server address, web session cookies, web storage and notification configuration on the phone. The website loads from the server you choose.
* Your server processes session titles, messages, replies, files and operational data. Agents may send content to their configured model providers and tools. Check the server configuration before sharing sensitive material. Some web deployments enable optional usage analytics through PostHog.
* For push alerts, the server stores the registered device token. Google Firebase Cloud Messaging handles delivery using device identifiers and a session ID. Companion fetches the title and a preview of the latest reply directly from your server. The expanded notification can show the first paragraph, up to 500 visible characters. On older servers the phone also fetches up to 12 recent messages to find the matching reply. Anyone able to see notifications on your phone, lock screen or paired glasses may see this information.
* An authorized Android companion app signed with the same certificate can request the session list, recent messages and confirmed replies using the phone's authenticated connection.
* The optional Display launcher stores a revocable pairing credential in browser storage and its digest on the server. It sends a request to open the session list through Firebase. It cannot retrieve the conversation. Revoke the pairing in the phone app.
* The glasses client uses the authenticated phone connection for session titles, recent messages and confirmed replies. Android text to speech can play responses through the current audio output. Check where audio will play before using it. Captured video clips are silent. Selected media is uploaded only when you confirm a reply.
* When using experimental glasses features, Meta software may process device interactions, speech and camera input under its own settings and [privacy policy](https://www.facebook.com/privacy/policy/). A connected client can display chat content on the glasses. Review dictated text and selected media before sending them to your server. Available features depend on the client and device.

## Controls and retention

Disable notification display in Android settings. Revoke wearable permissions in the connected app or Meta AI. Clear app data to remove local settings and sign-in state. Copies on your server and at connected providers have separate retention periods. Ask your server operator to remove a device registration, delete stored conversations or explain backups. Previously sent messages may already have triggered actions.

For questions about this client, use the Issues tab of the Companion project on GitHub. It is public. Do not post personal data, credentials or conversation contents. Direct private data requests to your server operator.
