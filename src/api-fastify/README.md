Fastify API for VindiStream

Routes added:
- GET /api/social/posts?school_id=
- POST /api/social/posts (multipart/form-data or JSON) Authorization: Bearer <token>
- DELETE /api/social/posts/:id Authorization: Bearer <token>
- GET /api/social/payouts?school_id= Authorization: Bearer <token>
- POST /api/social/payouts Authorization: Bearer <token>

Run locally:

```bash
npm run api:fastify
```

Environment variables required:
- NEXT_PUBLIC_SUPABASE_URL or SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY

Note: these routes use the Supabase service role key for server-side operations; keep it secret.
