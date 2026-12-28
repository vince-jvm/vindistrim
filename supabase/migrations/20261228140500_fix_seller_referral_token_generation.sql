CREATE OR REPLACE FUNCTION public.generate_seller_referral_token()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.referral_token IS NULL OR length(NEW.referral_token) < 24 THEN
    NEW.referral_token := replace(gen_random_uuid()::text, '-', '');
  END IF;
  NEW.duplicate_key := lower(regexp_replace(
    coalesce(NEW.business_name, '') || '|' || coalesce(NEW.location, '') || '|' || coalesce(NEW.phone, ''),
    '[^a-z0-9|]+', '', 'g'
  ));
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
