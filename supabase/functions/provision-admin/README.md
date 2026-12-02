# Provision the Supabase admin

Deploy this function and set a private `ADMIN_PROVISION_SECRET`:

```sh
supabase functions deploy provision-admin
supabase secrets set ADMIN_PROVISION_SECRET="use-a-long-random-value"
```

Call it once with the admin email and password. The secret must never be placed in frontend code.

```sh
curl -X POST "https://YOUR_PROJECT_REF.supabase.co/functions/v1/provision-admin" \
  -H "Content-Type: application/json" \
  -H "x-provision-secret: YOUR_ADMIN_PROVISION_SECRET" \
  -d '{"email":"admin@example.com","password":"ReplaceWithARealPassword1","name":"Super Admin"}'
```

The function creates or updates the Auth user, confirms the email, and upserts the matching `public.users` row with `role = admin` and `is_admin = true`. After provisioning, sign in through the application with the same email and password.