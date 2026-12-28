# AI Marketing Agent Setup

The admin workspace uses a configurable server-side text model for campaign strategies and unpublished social, email, and ad-copy drafts. The agent has fixed, allowlisted Supabase queries and provider adapters; it does not receive database credentials or scrape private profiles or personal data.

## Apply and deploy

1. Apply migrations `20260933` through `20260939` in order, then apply `20261016090000_ai_marketing_competitors.sql`, `20261016091000_marketing_studio_monthly_plan_limits.sql`, `20261020100000_ai_marketing_attribution.sql`, `20261020110000_marketing_social_publishing.sql`, `20261023120000_ai_marketing_scheduled_campaign_guard.sql`, `20261209090000_facebook_notification_channels.sql`, and `20261211090000_complete_facebook_pages_integration.sql`. Migration `20260938` creates the `marketing-ads` bucket for generated creatives. Migration `20260937` adds delivery caps and an atomic usage ledger. The 20261016 migrations add the backend-only competitor watchlist and plan-based monthly limits. The attribution migration records UTM tags on registrations and orders, adds conversion events, and enables the dashboard to report campaign-attributed paid sales. The social-publishing migrations add encrypted account metadata, OAuth state, durable publishing, historical insights, and the opt-in Facebook live-announcement queue.
2. Deploy `ai-marketing-agent`, `ai-marketing-scheduled`, and `marketing-social` with the Supabase CLI. Keep JWT verification enabled for `ai-marketing-agent`. `marketing-social` has gateway JWT verification disabled so the cron job can reach its secret-protected scheduler action; the function itself verifies the Supabase user JWT and admin role for every dashboard action.
3. Configure Supabase Edge Function secrets. Never put provider credentials in Vite/browser environment variables:
  - For Ollama, set `AI_MARKETING_MODEL_PROVIDER=ollama`, `OLLAMA_BASE_URL=https://139.162.128.115/marketing-renderer/ollama`, `OLLAMA_API_KEY` to the same long random value as Linode `OLLAMA_PROXY_TOKEN`, and `OLLAMA_MODEL=qwen3:4b` (or another installed Qwen3 tag). These are server-side secrets; the browser never receives the endpoint or token. Keep the Ollama daemon bound to `127.0.0.1:11434` and allow public traffic only to the existing TLS reverse proxy.
  - Alternatively, set `AI_MARKETING_MODEL_PROVIDER=openai`, `OPENAI_API_KEY`, and optionally `OPENAI_MARKETING_MODEL` (default `gpt-6-luna`). Provider and model changes require only Edge Function secret configuration, not application code changes.
  - `OPENAI_API_KEY` is required for branded image generation and AI voiceovers in Marketing Studio. Ollama handles text strategy, competitor analysis, targeting suggestions, and copy; existing OpenAI/Replicate image and video adapters remain separate.
  - `REPLICATE_API_TOKEN` for AI video rendering. OpenAI's Sora video API was discontinued on September 24, 2026. Optionally set `REPLICATE_VIDEO_MODEL` to a Replicate image-to-video model slug; the default is `wan-video/wan-2.2-i2v-fast`.
   - `SENDGRID_API_KEY`, `SENDGRID_OPTED_IN_LIST_ID`, `SENDGRID_SENDER_ID`, and `SENDGRID_SUPPRESSION_GROUP_ID` for SendGrid delivery. The configured list is the only address audience this agent may send to; configure it as an opted-in list.
   - `META_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID`, and `META_GRAPH_API_VERSION` for authorized Meta ad account campaign analysis.
   - `META_PAGE_ACCESS_TOKEN` with `META_PAGE_ID` (Facebook Page posts) and/or `META_IG_USER_ID` (Instagram business account), plus `META_GRAPH_API_VERSION`. The token needs `pages_manage_posts` and `instagram_content_publish`.
  - Brand labels use Lato Bold, served from the Google Fonts repository; no font secret is required. The logo comes from Admin > Branding (PNG or JPEG).
   - `TIKTOK_ACCESS_TOKEN` and `TIKTOK_PRIVACY_LEVEL` for an authorized TikTok creator account with the approved `video.publish` scope. Videos are uploaded directly, so no verified domain is needed. TikTok's publishing client must be audited for public visibility.
   - Existing `AI_MARKETING_CRON_SECRET` for scheduled runs.
4. Set the app's `SUPABASE_URL`, anon key, and service role key as Supabase function environment values. The service role key is only used inside Edge Functions.

## Delivery behavior

- Email body must be generated or entered as an email draft, then explicitly approved by an admin. In Autonomous mode, “Send to opted-in list” schedules the approved email through SendGrid if the atomic daily recipient cap allows it. Copilot and Semi-Autonomous create an approval task; an admin can then execute that task.
- The SendGrid function checks the configured list's current contact count immediately before reserving cap capacity. It creates a Single Send and schedules it immediately. Provider errors are audited. If scheduling outcome is uncertain, capacity stays reserved until reconciled so a retry cannot exceed the cap.
- Meta account analysis reads campaigns using the configured access token. Meta ad creation and launch are not enabled yet: account currency, page/creative assets, objective, destination, targeting, and a Meta launch API contract must be configured before the agent can spend the BWP caps. No Meta campaign is created or changed by this version.
- External integrations use only the configured business accounts/audience. The agent does not harvest personal contacts from public pages. SendGrid only receives the configured opted-in list; Meta access is limited to the authorized ad account token.
- Caps can be adjusted from the AI Marketing dashboard. PostgreSQL serializes server-side reservations before implemented SendGrid delivery. The reservation function also enforces daily and monthly paid-ad limits for a future Meta launch adapter. Setting a cap to zero disables that channel.
- Use the campaign workspace's tracked-link builder to create a link for each channel, or add standard `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, and `utm_term` parameters yourself. The site retains campaign tags across navigation in the visitor's browser, records them with registrations, and snapshots them on orders. New visitor sessions are counted per browser tab session. The dashboard and AI campaign strategy use aggregate registrations and paid/shipped/delivered orders from the last 30 days; revenue is kept separate by order currency. Existing orders and registrations cannot be attributed retroactively.

## Ollama on Linode

1. Install Ollama on the existing Linode host and pull the selected model, for example `ollama pull qwen3:8b`. Keep Ollama bound to `127.0.0.1`; do not open port 11434 in the Linode firewall.
2. Add `OLLAMA_UPSTREAM_URL=http://127.0.0.1:11434/api/chat` and a long random `OLLAMA_PROXY_TOKEN` to `/etc/vindi-marketing-renderer.env`. Set the exact same token as the Supabase Edge Function secret `OLLAMA_API_KEY`.
3. Install the updated `marketing_renderer/vindi-marketing-renderer.nginx.conf`, reload Nginx, and restart `vindi-marketing-renderer`. The `/marketing-renderer/ollama/` route forwards only authenticated requests to loopback Ollama over the existing HTTPS listener. The Python proxy caps input/output sizes, inference time, and generated tokens.
4. Set the four Ollama Edge Function secrets above, then deploy `ai-marketing-agent` and `ai-marketing-scheduled`. The dashboard reports provider/model configuration but never returns endpoint or token values.

The current Linode has no GPU. Its Qwen3 4B smoke test generated about 0.4 tokens/second, so full strategy and campaign requests can be slow or exceed Edge Function execution limits. Use a GPU-backed or faster CPU Ollama host for production throughput; the model tag and endpoint remain configurable without application code changes.

Research accepts only manually added public HTTPS pages, respects each site's `robots.txt`, rejects redirects/private-network addresses, and reads one bounded HTML page per run. It does not scrape social profiles or collect personal data. Public engagement metrics are included only when present in public structured page data; competitors without that data are explicitly marked unavailable. Research is saved in the audit trail and can optionally inform an unpublished draft.

## Social publishing

The existing `ai-marketing-agent` social action remains a separate legacy adapter using its environment-wide provider credentials. The new Marketing Studio **Social publishing** tab uses selected OAuth-linked accounts and the durable `marketing-social` queue described below. Do not treat the legacy provider credentials as proof that an OAuth account is connected.

### OAuth-linked accounts and publishing queue

1. Use the VindiStream Meta Business app with Facebook Login for Business and the Pages/Instagram products required by the selected features. The app’s Valid OAuth Redirect URI and the `META_OAUTH_REDIRECT_URI` Edge Function secret must match exactly; the current callback is `https://www.vindistream.com/meta-oauth-callback.html`. This standalone popup callback relays the one-time OAuth response to the open admin dashboard. It does not use Supabase Auth’s `/auth/v1/callback`.
2. Create two Facebook Login for Business configurations, both using **User access tokens**. The app calls `/me/accounts` and lets a person select Pages, so do not substitute a System User token configuration:
   - Page connection: `pages_show_list`, `pages_read_engagement`, and `pages_manage_posts`.
   - Marketing Studio: those Page permissions plus `read_insights`, `instagram_basic`, `instagram_content_publish`, and `instagram_manage_insights` for the features enabled in the product.
   The OAuth request sends the matching `config_id`, code response type, exact redirect URI, and state. It deliberately sends no `scope` parameter; configure permissions in the Business Login configuration. This addresses Meta’s `Invalid Scopes: pages_manage_posts` response without removing the needed permission.
3. Configure and verify the permissions’ App Review/Standard or Advanced Access status in the Meta dashboard. Requirements depend on the app release mode and accessed assets; this repository cannot verify approval. The person connecting needs Page `CREATE_CONTENT` (or its `PROFILE_PLUS_CREATE_CONTENT`/full-control equivalent) for publishing. Page Insights additionally requires `read_insights`, `pages_read_engagement`, and the Page `ANALYZE` task or its equivalent. Instagram discovery requires a linked professional account. Meta’s current Page Video API guide uses the Page permissions above and a User access token for resumable upload; it does not require adding `publish_video` to this flow.
4. Set these Supabase Edge Function secrets:
   - `META_APP_ID`, `META_APP_SECRET`, `META_GRAPH_API_VERSION` (a supported version such as `vXX.0`), and `META_OAUTH_REDIRECT_URI`.
   - `META_FACEBOOK_PAGE_CONFIG_ID` and `META_MARKETING_SOCIAL_CONFIG_ID` from the two User access token Business Login configurations. Do not use sample IDs or include credentials in frontend environment variables.
   - `SOCIAL_TOKEN_ENCRYPTION_KEY`: configure a random 32-byte key encoded as Base64, Base64URL, or 64-character hex (for example `openssl rand -base64 32`, or `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`). The function accepts a trailing newline from command output, but do not include surrounding quotes. Keep a protected backup and retain the same key across deployments; changing it makes existing encrypted social tokens unreadable unless they are migrated/re-encrypted first.
   - `AI_MARKETING_CRON_SECRET`: a long random secret, also used by the existing scheduled marketing function.
   - Optional emergency stop: `SOCIAL_PUBLISHING_PAUSED=true`. Also pause the AI Marketing Agent from the dashboard to stop queue claims immediately.
3. Set up the server-side scheduler with the `pg_cron`, `pg_net`, and Vault extensions. Store `SUPABASE_URL` and `AI_MARKETING_CRON_SECRET` in Vault (never in SQL source control). A project-specific schedule can call the function every minute:

```sql
select cron.schedule(
  'marketing-social-due-publisher',
  '* * * * *',
  $$
  select net.http_post(
    url := rtrim((select decrypted_secret from vault.decrypted_secrets where name = 'SUPABASE_URL' limit 1), '/')
      || '/functions/v1/marketing-social',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'AI_MARKETING_CRON_SECRET' limit 1)
    ),
    body := '{"action":"run_due"}'::jsonb
  );
  $$
);
```

5. In the admin dashboard, use **Connect Meta account**, select only the Pages or Instagram professional accounts VindiStream should manage, and review the displayed permissions, Page tasks, and expiry. Disconnecting removes the stored VindiStream credential and disables live announcements; use Meta Business Integrations to revoke the app’s permissions. Reauthorization is the token-refresh flow. Never enter a social password in VindiStream.
6. Select a completed Studio project and target account(s), edit or generate per-platform captions, optionally associate a campaign, and preview the media before scheduling. Facebook supports text, native link posts, up to 10 generated images in a post, and MP4 videos through Meta’s resumable upload API. Instagram supports image posts, carousels of up to 10 generated images, and renderer-produced portrait videos. The private Marketing Studio bucket currently caps video uploads at 25 MB; images are checked for type, size, and dimensions. Existing approval controls, atomic daily limits, retries, and ambiguous-outcome protection remain in effect.
7. In Account Settings → Notifications, enable **Announce when my stream goes live** separately for each connected Page. Announcements run through the existing `marketing-social` minute scheduler and include the host name, stream title, VindiStream watch URL, and stream thumbnail when available. They create a normal Page post; they do not start a Facebook Live broadcast and do not guarantee follower push delivery.
6. Copilot and Semi-Autonomous jobs require approval; Autonomous jobs can publish under the daily limit. The database claim function enforces the cap atomically and respects the agent pause state. Set the limit to zero to disable new claims. The server kill switch is `SOCIAL_PUBLISHING_PAUSED=true`; for an incident, set it and pause/disable the cron job. A platform timeout or ambiguous response is not automatically retried; verify the account for an existing post before creating a new job.

The Social publishing tab reports confirmed publications, campaign-linked job history, post metrics, and daily Page Insights snapshots. Facebook media views and unique media viewers use current `post_media_view`, `post_total_media_view_unique`, `page_media_view`, and `page_total_media_view_unique` metrics; unique viewers are not labeled as reach. Reactions, comments, shares, and page-post engagements appear only when Meta returns them. Page Insights may be unavailable for Pages with fewer than 100 likes. Permission, Page-task, app-review, eligibility, or metric-retirement errors are not converted into fabricated zero values. Metrics can overlap across posts/accounts. Registration, seller, and order outcomes come from first-party UTM attribution and are not claimed as caused by a post without sufficient evidence. No production OAuth, publishing, scheduler, or insights test is verified until run against the deployed Meta app and designated test assets.

## Branded creatives

Generated ads include text, a professional image (OpenAI `gpt-image-2.6-sunburst`), and a video rendered by Replicate from the branded image frame. Every image gets a brand bar with the Vindistream logo and "Designed by Vindistream"; if the logo is missing or Lato cannot be fetched, no ad is sent. Emails and captions carry the same label. The video model cannot guarantee the bar stays visible in every frame. If video generation does not finish in time, TikTok is skipped for that run. TikTok's own AI-content flag is still sent for generated video, as the platform requires disclosure.

## Marketing Studio voiceovers

Short Video Creator uses the server-side `OPENAI_API_KEY` to generate narration while rendering MP4s. Select a natural-sounding voice profile, delivery style, and language; the current choices include English and beta Nyanja/Chichewa, Bemba, Tonga, and Lozi. Local-language pronunciation and fluency can vary, so have a fluent speaker review the rendered video before publishing.

You can upload a source MP4 (up to 24 MB) instead of using a photo slideshow. The source video's own audio is not retained. An uploaded MP3, WAV, OGG, AAC, or M4A soundtrack (up to 15 MB) can be mixed with the generated narration. Automatic music balancing uses FFmpeg side-chain compression to lower the uploaded soundtrack while narration is audible. Automatic subtitles are generated from the supplied narration script and displayed over the video; timing is estimated from the script rather than speech-recognition timestamps, so review subtitle synchronization before export. Finished MP4s remain in the private Marketing Studio bucket and can be previewed or downloaded from My Designs.

## Scheduled analysis

The scheduler is not created by the frontend or Edge Function deployment. Enable `pg_cron`, `pg_net`, and Vault in Supabase, store `SUPABASE_URL` and `AI_MARKETING_CRON_SECRET` in Vault, and create the job in the Supabase SQL Editor. For example, this runs analysis hourly:

```sql
select cron.schedule(
  'ai-marketing-bounded-analysis',
  '0 * * * *',
  $$
  select net.http_post(
    url := rtrim((select decrypted_secret from vault.decrypted_secrets where name = 'SUPABASE_URL' limit 1), '/')
      || '/functions/v1/ai-marketing-scheduled',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'AI_MARKETING_CRON_SECRET' limit 1)
    ),
    body := '{}'::jsonb
  );
  $$
);
```

Each run performs the bounded Analyze → Plan → Create → Execute → Measure → Optimize cycle using aggregate VindiStream data and internal campaign metrics. In Autonomous mode, the first scheduled run per UTC day atomically claims the campaign slot, generates one campaign, and attempts one email to the configured opted-in SendGrid list, subject to the daily recipient cap. It also attempts one social batch: Facebook if its Page credentials are configured, Instagram if its credentials and image URL are configured, and TikTok if its user token and verified video URL are configured. Subsequent hourly runs continue analysis and measurement but do not regenerate or resend the campaign that day. A failed or ambiguous provider attempt is not automatically retried that day; inspect the action log and provider account before retrying. TikTok returns an asynchronous publish ID, so acceptance means processing was started, not that the post is already live. Missing platform setup skips that platform; provider failures are recorded in the action log. Other modes do not publish from the scheduled run.

## Security controls

- Existing admin role checks protect the route and every Edge Function request.
- Browser clients cannot query marketing tables directly. The Edge Function accepts named actions and uses fixed, bounded business-data queries.
- Approval and delivery actions create audit records. Provider tokens are read only by the Edge Function and never returned to the dashboard.
- The agent compares campaign recommendations against stored impressions, clicks, conversions, and spend, and records both metrics and recommendations. Recommendations never alter settings or delivery.
- The environment kill switch is `AI_MARKETING_AGENT_PAUSED=true`. Disable the cron job as well during incident response.

For current provider API requirements, verify the SendGrid Marketing Campaigns API and Meta Marketing API permissions for the connected accounts before enabling production access.
