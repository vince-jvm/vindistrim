# Bible passage lookup

The function fetches KJV passages from bible-api.com. NIV and ESV passages are
fetched through API.Bible so their licensed text is not bundled in the client or
stored in the repository.

To enable NIV and ESV, obtain an API.Bible account and access to both
translations. Set the API key and the Bible IDs for the editions available to
your account as Supabase function secrets:

```powershell
supabase secrets set BIBLE_API_KEY=your_api_key BIBLE_API_ID_NIV=your_niv_bible_id BIBLE_API_ID_ESV=your_esv_bible_id
```

Replace each sample value with the API key or Bible ID from your account.

For local Supabase development, add the same names to `supabase/functions/.env`
and serve functions with `supabase functions serve --env-file supabase/functions/.env`.
Never put the API key in a `VITE_` variable or browser code.

The NIV and ESV options report a configuration error until the corresponding
licensed API.Bible credentials and translation IDs are available. API.Bible
copyright metadata is retained and shown with the scripture overlay.
