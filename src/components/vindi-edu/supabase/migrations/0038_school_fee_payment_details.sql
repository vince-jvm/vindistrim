-- Migration: Add school payment details for fee payments
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS payment_details JSONB;

COMMENT ON COLUMN public.schools.payment_details IS 'Stores school bank/mobile-money payment details for parent fee payments';
