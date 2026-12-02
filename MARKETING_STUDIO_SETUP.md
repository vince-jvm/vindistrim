# Marketing Studio Setup

Marketing Studio is available to authenticated users from the Business Tools navigation. Basic templates, editing, project saving and PNG/JPG export work without paid provider credentials. The previous AI Marketing Agent operations dashboard remains admin-only.

## Database and storage

Apply `supabase/migrations/20261014_marketing_studio.sql` before deploying the function. Projects and assets are protected by owner-based RLS. Studio uploads are private in the `marketing-studio` bucket and served with expiring signed URLs. Uploads accept JPG, PNG and WebP up to 10 MB in the UI; the bucket enforces its own 25 MB ceiling and MIME allowlist.

Generation limits start at zero. An operator must configure the intended per-user daily copy/image limits and monthly video limit in `public.marketing_studio_settings`; do not accept quota values from the browser. Usage reservations are serialized by user and generation type through `reserve_marketing_studio_usage` and every provider attempt is recorded.

## Linode FFmpeg Renderer

The short-video creator uses the existing Linode host at `139.162.128.115` and its installed FFmpeg 6.1.1. It renders template MP4s locally with `libx264`, `drawtext`, and AAC; there is no per-render third-party rendering API. Jobs are user-JWT authenticated, project-owner checked, tied to a server-reserved video credit, and written to a private signed Storage upload. The service binds only to `127.0.0.1:8002`; Nginx exposes only the renderer path over the issued short-lived IP certificate.

Renderer files live in `marketing_renderer/`. Copy that directory to the Linode, then run as root:

```bash
cd /path/to/marketing_renderer
bash install.sh
```

The installer creates `vindi-marketing-renderer.service`, configures the HTTPS Nginx vhost, validates Nginx before reloading it, and adds a Certbot deploy hook. It does not change the existing MAS API service. Verify with:

```bash
systemctl status vindi-marketing-renderer --no-pager
curl --fail https://139.162.128.115/marketing-renderer/healthz
```

The IP certificate expires after a week by design. Certbot's scheduled renewal is enabled; its deployment hook reloads Nginx after successful renewal. Do not delete the existing `api.vindistream.com` certificate or edit the MAS service for this renderer.

## Supabase Edge Function

Set the HTTPS renderer base URL as a Supabase Edge Function secret, then deploy:

```bash
supabase secrets set MARKETING_RENDERER_URL=https://139.162.128.115/marketing-renderer
supabase functions deploy marketing-studio-generate
```

The Edge Function continues to require the standard Supabase `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` secrets. Copy/image generation can use `OPENAI_API_KEY`, `OPENAI_MARKETING_MODEL` (defaults to `gpt-4o-mini`), and `OPENAI_IMAGE_MODEL` (defaults to `gpt-image-2.6-sunburst`). Legacy `gpt-image-1`, `gpt-image-2.6`, and `gpt-image-2.5` values are mapped to the current Sunburst model. Image requests use medium quality and select portrait, square, or landscape output sizes. OpenAI credentials remain server-side. The video renderer requires no provider API key or per-video rendering subscription.

The renderer validates JWTs and project ownership against the configured Supabase project, checks the pre-reserved video usage row, accepts only same-project signed Studio assets or images belonging to the selected Marketplace product, and never accepts arbitrary remote URLs. Signed input/output URLs are held in memory only and removed from job state at completion. Uploads are private, output MP4 download links expire after one hour, and failed jobs appear in project status.

## Deployment and checks

1. Apply the migration to the existing Supabase project.
2. Set generation limits in `marketing_studio_settings` after reviewing provider costs.
3. Set generation limits in `marketing_studio_settings`; video usage starts disabled at zero.
4. Install the Linode renderer and verify its HTTPS health endpoint.
5. Set `MARKETING_RENDERER_URL`, then deploy `marketing-studio-generate` and the VindiStream frontend.
6. Verify project isolation with two authenticated accounts, private upload/signing, PNG/JPG export, 15/30/45/60-second MP4 renders, retries, status polling, and MP4 download.

No external social publishing is performed by the Studio. Sharing uses the browser share sheet or copies text, and always remains user initiated.