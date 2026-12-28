# Unified notification system deployment

## Database and Edge Functions

Apply the migrations in order, including:

- `20261203223000_room_chat_prayer_subscriptions.sql`
- `20261203234000_unified_notification_foundation.sql`

Deploy these functions from the repository so the project configuration is applied:

- `process-notification-queue`
- `notify-room-activity-subscribers`
- `notify-permanent-room-subscribers`
- `send-push-notification`

The notification worker has gateway JWT verification disabled because it accepts either a verified user token (restricted to that user's queued deliveries) or the service-role token (for scheduled processing). The function verifies both forms itself. Keep `SUPABASE_SERVICE_ROLE_KEY` on the server and never add it to frontend environment variables.

The room activity and permanent-room functions continue to require a signed-in user. Permanent-room go-live alerts are queued for Android/mobile push only; chat and prayer activity also creates an in-app notification.

## Queue schedule

Configure a Supabase scheduled HTTP request to call the worker every minute:

```text
POST https://<project-ref>.supabase.co/functions/v1/process-notification-queue
Content-Type: application/json
Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>
apikey: <SUPABASE_SERVICE_ROLE_KEY>

{"limit":200}
```

Store the service-role key in the scheduler's protected secret/header configuration, not in this repository. Scheduled runs process due notifications and store campaigns, and retry transient delivery failures with backoff. Authenticated user requests can only process their own notifications; internal room alerts pass an event ID so they cannot drain unrelated queues.

## Provider configuration

Set only the provider secrets you intend to use:

- Android/mobile push: `FCM_SERVICE_ACCOUNT_JSON`
- Browser push: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`
- WhatsApp: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_NOTIFICATION_TEMPLATE_NAME`; optionally set `WHATSAPP_GRAPH_API_VERSION` and `WHATSAPP_TEMPLATE_LANGUAGE`

WhatsApp delivery requires an approved template and a verified, category-specific user consent. The current UI records consent as pending; a trusted verification/opt-out webhook is not included yet, so WhatsApp items are skipped until that verification flow is deployed. Messenger delivery is not implemented. Facebook Page updates are published manually through Account Settings, not delivered by this notification queue.

Seller Hunter WhatsApp outreach uses the same `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_GRAPH_API_VERSION`, and `WHATSAPP_TEMPLATE_LANGUAGE` secrets. Set `WHATSAPP_OUTREACH_TEMPLATE_NAME` to a Meta-approved marketing template with one body text parameter; `WHATSAPP_OUTREACH_TEMPLATE_LANGUAGE` can override the shared language. Do not reuse the notification template for marketing outreach. An explicitly configured `WHATSAPP_PROVIDER_API_URL` and `WHATSAPP_PROVIDER_API_KEY` remain supported as an alternative provider. Outreach still requires an approved message and recorded, unexpired consent for that prospect and channel. Use international phone numbers (`+countrycode`); Zambian local numbers are normalized automatically.

Email is not currently a queue channel; the checkout email function is still a scaffold and must be replaced with a configured mail provider before treating email as delivered.

## Verification

After deployment, verify an in-app notification first, then test Android and browser push only on devices that have registered and authorized those channels. In Store Office, enable store marketing, select default channels, and create a campaign for a test follower who opted into the matching category. Check delivery attempts and outcomes in Store Office campaign analytics.

Do not mark an order payment as confirmed until the store has verified it. Order notifications are generated from order creation and subsequent confirmed status transitions.

## Facebook Page updates

Apply `20261209090000_facebook_notification_channels.sql` and `20261211090000_complete_facebook_pages_integration.sql` after the existing marketing social publishing migration, then redeploy `marketing-social`. Configure these Edge Function secrets:

- `META_APP_ID`
- `META_APP_SECRET`
- `META_GRAPH_API_VERSION` (a supported version such as `vXX.0`)
- `META_OAUTH_REDIRECT_URI` (the exact public URL of `/meta-oauth-callback.html`, also registered in the Meta app)
- `META_FACEBOOK_PAGE_CONFIG_ID`
- `META_MARKETING_SOCIAL_CONFIG_ID`
- `SOCIAL_TOKEN_ENCRYPTION_KEY` (random 32-byte key encoded as Base64, Base64URL, or 64-character hex; keep it only in Supabase secrets and retain the same key across deployments)

In Meta, use Facebook Login for Business with two **User access token** configurations: the Page connection configuration includes `pages_show_list`, `pages_read_engagement`, and `pages_manage_posts`; Marketing Studio adds `read_insights`, `instagram_basic`, `instagram_content_publish`, and `instagram_manage_insights` for its enabled features. Configure permissions inside Business Login; the application sends a `config_id` and does not send OAuth `scope`. The configured redirect is `https://www.vindistream.com/meta-oauth-callback.html`; it must match the Meta Valid OAuth Redirect URI and the Edge Function secret exactly. Do not substitute Supabase Auth’s callback. Meta may require App Review, Advanced Access, and Business Verification before users outside the app’s test roles can connect or publish; confirm current approval in Meta’s dashboard.

Signed-in users can connect Pages they manage to their profile or an owned store in **Account Settings → Notifications**, publish a text update, and opt in per Page to automatic posts when their VindiStream stream starts. These are normal Facebook Page posts, not individual follower notifications, Messenger broadcasts, or Facebook Live broadcasts. A live post includes the host, stream title, VindiStream viewing URL, and thumbnail when one is available. The announcement queue is idempotent and avoids automatic retries when a provider outcome is ambiguous. Page tokens remain encrypted server-side, and the feature never asks for a Facebook password.

Marketing Studio supports native Facebook link posts, up to 10 generated images in one post, Instagram image carousels of up to 10 generated images, and MP4 uploads using Meta’s resumable Video API. The private Studio bucket caps videos at 25 MB. Historical Page Insights require `read_insights`, `pages_read_engagement`, and the Page’s `ANALYZE` task or its equivalent; Meta does not return insights for Pages with fewer than 100 likes. The dashboard records daily `page_media_view`, `page_total_media_view_unique`, and `page_post_engagements` and uses current post media-view metrics instead of deprecated impressions metrics.
