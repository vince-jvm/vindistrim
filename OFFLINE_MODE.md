# Offline and low-network support

The app now detects actual VindiStream reachability in addition to browser and Capacitor connection events. It reports slow or unstable connectivity, applies saved data-usage preferences to video playback, and keeps selected content and drafts available on the current device.

## What is available offline

- The service worker may serve the previously loaded app shell and same-origin static assets. It does not cache Supabase responses, authentication traffic, or user-specific API data.
- Marketplace collections and product listings are cached for 24 hours. Previously cached products are shown when the app cannot reach the service.
- Room chat history is cached for 12 hours. Signed-in users can queue up to 100 room messages for later delivery; queued and failed messages remain visibly unsent until the server confirms them.
- Enrolled-class summaries and class material metadata are cached per user. Study files are saved only after the user downloads them while online; files are limited to 25 MB each and 100 MB total per user, with a 30-day expiry.
- AI assignment title, instructions, and generated text are saved as a per-user local draft for seven days. AI generation and submission remain online-only.
- Data saver, autoplay, image loading, Wi-Fi-only study downloads, and preferred video quality settings are stored with Capacitor Preferences. Account Settings reports cached browsing size, saved study-file size, and queued-action count; its clear-cache action preserves drafts, queued messages, and downloaded files.

Offline data uses IndexedDB namespaces scoped by user where appropriate. User-scoped cache entries, queued actions, and study files are cleared when the signed-in account changes or signs out. Authentication credentials are not copied into the offline database.

## Deployment and Android setup

1. Apply `supabase/migrations/20261203235000_service_chat_offline_idempotency.sql` before deploying the client. The migration adds the unique client action ID needed to safely retry a room message if the server accepted it but the response was lost.
2. Install dependencies with the repository package manager, then run `npx cap sync android` so the Capacitor Network and Preferences plugins are registered in the Android project.
3. Build and deploy the web client. Do not deploy the migration or client automatically as part of this change.

## Deliberate limitations

Payments, donations, authentication/password changes, account deletion, moderation actions, and live-stream delivery confirmations are never placed in the offline action queue. Purchases, live broadcasts, live sessions, AI generation, and server-side assignment submissions require a working connection. Stream media itself is not cached.

Offline message sync is idempotent and only removes a queued message after server confirmation. A permanent server rejection is retained as a failed message; users can retry it or discard it and send a corrected message.

## Device verification

Before release, verify on an Android device and a browser with network throttling: open the app online once, navigate offline, check the Marketplace and previously downloaded class materials, queue a signed-in room message, restore connectivity, and confirm the message appears once in the room. Also verify that signing out removes that account's offline files and queued messages. These device/network simulations have not been performed as part of the code change.
