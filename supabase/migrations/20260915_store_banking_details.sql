-- Add banking details column to stores table for payout configuration
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'stores'
      AND column_name = 'banking_details'
  ) THEN
    ALTER TABLE public.stores
      ADD COLUMN banking_details JSONB;
  END IF;
END $$;

-- Add a note to withdrawals so payout instructions can be captured per request
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'marketplace_withdrawals'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'marketplace_withdrawals'
      AND column_name = 'payout_details'
  ) THEN
    ALTER TABLE public.marketplace_withdrawals
      ADD COLUMN payout_details JSONB;
  END IF;
END $$;
