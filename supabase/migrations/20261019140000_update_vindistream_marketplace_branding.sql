update public.store_settings
set value = to_jsonb('GLOBAL MARKETPLACE'::text), updated_at = now()
where key = 'branding_tagline'
  and value = to_jsonb('GLOBAL STREAMING PLATFORM'::text);

update public.store_settings
set value = to_jsonb('Vindi Stream is a global marketplace and business platform for live streaming, live chat rooms, school management, online stores, and an AI-powered marketing studio that helps businesses plan, create, and run configurable autonomous marketing campaigns.'::text),
    updated_at = now()
where key = 'branding_description'
  and value = to_jsonb('Vindi Stream is a global streaming platform for businesses, organizations, churches, online stores, sports clubs, creators, and communities.'::text);
