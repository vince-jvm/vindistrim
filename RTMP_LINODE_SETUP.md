# Linode RTMP Ingest Setup

This configuration uses the existing Linode at `139.162.128.115` for RTMP ingest and HLS playback. Nginx-RTMP listens on TCP `1935`; browser playback is HLS over the Linode IP certificate at `https://139.162.128.115/hls/live/<stream-key>.m3u8`. RTMP stream keys are generated and registered by VindiStream before an encoder may publish.

## 1. Apply VindiStream changes

Apply `supabase/migrations/20261014120000_rtmp_ingest_hardening.sql` and deploy the updated Edge Function:

```bash
supabase db push
supabase functions deploy rtmp-verify
```

`supabase/config.toml` sets `verify_jwt = false` for this function because RTMP server callbacks cannot provide a Supabase user JWT. The function verifies user JWTs for browser actions and requires `RTMP_WEBHOOK_SECRET` for every ingest callback. Keep this secret off the frontend.

## 2. Configure credentials on the Linode

Copy both `marketing_renderer/` and `rtmp_server/` to the same parent directory on the Linode, then set the root-owned `/etc/vindi-marketing-renderer.env` values before running the installer:

```text
MARKETING_SUPABASE_URL=https://rhmnqimurdtzpnhdsymi.supabase.co
MARKETING_SUPABASE_ANON_KEY=<the project's public anon key>
RTMP_WEBHOOK_SECRET=<a random secret shared with the Edge Function>
```

Generate the callback secret locally with `openssl rand -hex 32`, set it as a Supabase Edge Function secret and in the root-only Linode environment file. Do not put it in `VITE_*` variables, Nginx URLs or shell history. Store the standard Supabase `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as Edge Function secrets; do not copy the service-role key to the Linode.

The host already has FFmpeg 6.1.1 and an IP certificate for `139.162.128.115`. The installer adds the Nginx-RTMP module, a localhost-only callback/render service, TLS HLS serving and a Certbot renewal hook. Run it as root:

```bash
cd /path/to/vindistream/marketing_renderer
bash install.sh
```

The Nginx RTMP configuration is in `rtmp_server/nginx-rtmp.conf`. The installer includes it in the Nginx main context and runs `nginx -t` before reload. It does not replace the existing MAS API vhost or services.

## 3. Allow network traffic

In the Linode Cloud Firewall, allow inbound TCP `1935` for RTMP ingest. Keep TCP `80` available for ACME renewal and allow `443` for HTTPS HLS/playback and renderer requests. Do not expose renderer port `8002`; it binds only to loopback. The callback bridge also binds to loopback.

## 4. Configure and verify

Set the Edge Function renderer URL and deploy the updated video workflow:

```bash
supabase secrets set MARKETING_RENDERER_URL=https://139.162.128.115/marketing-renderer
supabase secrets set RTMP_WEBHOOK_SECRET=<same random secret configured on the Linode>
supabase functions deploy marketing-studio-generate
```

Verify services on the Linode:

```bash
systemctl status vindi-marketing-renderer nginx --no-pager
curl --fail https://139.162.128.115/marketing-renderer/healthz
ss -ltnp | grep -E ':1935|:443|:8002'
```

In VindiStream, choose RTMP mode, start the stream record, and copy the displayed ingest URL and stream key into OBS or the external encoder. VindiStream verifies connection state through `rtmp-verify`; the viewer uses the matching HLS URL. HLS is only written after a registered key is accepted. No public stream key is created automatically and no content is published externally.

## Notes

- RTMP ingest itself is plain RTMP on port `1935`; use a trusted network or an encoder tunnel if stream-key confidentiality on the network is required. HLS playback is HTTPS.
- The IP certificate is short-lived and renews automatically through Certbot. The installed deploy hook reloads Nginx after renewal.
- Video credits remain controlled by `marketing_studio_settings`; limits default to zero until an operator configures them.