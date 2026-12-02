# Music Maker setup

Music Maker is configured to use the open-source ACE-Step 1.5 model hosted on a VindiStream Linode. The administrator-only Supabase Edge Function authenticates users, submits generation requests to the private model API, polls for completion, and stores completed MP3s in the private Supabase Storage bucket.

## CPU Linode requirements and deployment

The included Docker configuration explicitly runs ACE-Step 1.5 on the CPU. It does not require a GPU, NVIDIA drivers, or NVIDIA Container Toolkit. CPU generation can be much slower than GPU inference; use a Linode with ample system RAM and disk space for the selected models and monitor memory and generation time during initial tests.

1. Install Docker Engine and Docker Compose on the x86_64 Linux Linode. Verify `docker compose version` works.
2. Copy the `music_generator` directory to the Linode, then create its secret environment file:

   ```bash
   cd /opt/music_generator
   cp .env.example .env
   chmod 600 .env
   ```

   Set `ACESTEP_API_KEY` in `/opt/music_generator/.env` to a long, random secret. Keep the API port bound to `127.0.0.1`; do not expose port 8001 directly to the public internet.
3. Start ACE-Step:

   ```bash
   sudo bash install.sh
   docker compose logs -f acestep
   ```

   The first launch downloads model files and may take a while. The configuration runs ACE-Step in API mode with `ACESTEP_DEVICE=cpu`, the `acestep-v15-turbo` model, and the smaller `acestep-5Hz-lm-0.6B` language model; model caches persist between restarts.
4. Expose the local API only through HTTPS. The provided [Nginx location snippet](./music_generator/linode-location.conf) proxies `/ace-step/` to the loopback-only ACE-Step API. Add it inside the existing HTTPS server block, then validate and reload Nginx:

   ```bash
   sudo nginx -t
   sudo systemctl reload nginx
   ```

   Confirm the endpoint is reachable at `https://YOUR_HOST/ace-step/health`. Keep the bearer-key requirement enabled; use a valid TLS certificate and do not configure a public HTTP proxy.

## Supabase and frontend configuration

1. Link the Supabase CLI to the project's Supabase project if it is not already linked:

   ```powershell
   npx.cmd supabase login
   npx.cmd supabase link --project-ref YOUR_PROJECT_REF
   ```

2. Apply migrations and deploy the Edge Function:

   ```powershell
   npx.cmd supabase db push
   npx.cmd supabase functions deploy music-maker
   ```

3. Configure the model endpoint and the same API key used by the Linode service as Supabase secrets:

   ```powershell
   npx.cmd supabase secrets set ACESTEP_API_URL=https://YOUR_HOST/ace-step ACESTEP_API_KEY=YOUR_RANDOM_SECRET MUSIC_GENERATION_ENABLED=true
   ```

   `ACESTEP_API_URL` must be HTTPS and include the `/ace-step` path when using the provided Nginx snippet. Never put the model API key in a browser environment variable. The function also requires its standard `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` secrets.
4. Configure the frontend's existing Supabase URL and anon key, then start the dashboard:

   ```powershell
   npm.cmd run dev
   ```

Generation remains disabled until `MUSIC_GENERATION_ENABLED=true`, `ACESTEP_API_URL`, and `ACESTEP_API_KEY` are configured.

## Usage, performance, and licensing

- Each administrator may submit up to five generation requests per UTC day. Failed generations count toward the limit; duplicate submissions with the same idempotency key do not consume another slot. Requests are not automatically retried.
- The dashboard offers 30-, 60-, and 90-second tracks. ACE-Step's API supports 10–600-second output; this application limits duration to 90 seconds and stops waiting after about 115 seconds. CPU generation may exceed that limit, in which case the app marks the generation failed; perform a test generation and measure its runtime before production use.
- Generation speed and capacity depend on the Linode CPU, system memory, model configuration, and queue. The service uses the ACE-Step task submission/status API; monitor RAM, disk space, and queue health.
- The ACE-Step source repository declares the MIT License. Model weights and bundled dependencies may have separate terms. Review all applicable licenses, including the exact downloaded model weights, before commercial use.
- The app requests MP3 output and stores it in the private `music-maker` bucket. Only the track's administrator can retrieve or delete it through the authenticated function. Deleting a completed or failed track removes the stored audio; queued and processing tracks cannot be deleted. A failed storage cleanup leaves the library record in place and returns an error.
- ACE-Step runs as a separate service on the Linode. The Supabase Edge Function calls it over HTTPS with bearer authentication; the model API port must remain private and must not be opened directly in the Linode firewall.
- Generated Music Maker tracks can be selected as background music in Marketing Studio's Short Video Creator. The selected audio is copied into that video's private project assets so the existing renderer can use it.

## Local validation

The regular frontend build and unit tests do not require a running model. To test real generation, deploy the migration and function, install ACE-Step on the CPU Linode, configure the secrets above, sign in with an administrator account, and submit a request from Music Maker. Measure the time for a 30-second track first.

## References

- [ACE-Step 1.5 project and deployment instructions](https://github.com/ACE-Step/ACE-Step-1.5)
- [ACE-Step API documentation](https://github.com/ACE-Step/ACE-Step-1.5/blob/main/docs/en/API.md)
