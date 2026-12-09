CREATE TABLE IF NOT EXISTS public.notification_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS stream_live boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS scheduled_reminder boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS prayer_reply boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS order_status boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS chat_mention boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS chat_mentions boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS attendance_notifications boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS results_notifications boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS announcement_notifications boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS message_notifications boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS event_notifications boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS email_notifications boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS sms_notifications boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS push_notifications boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS quiet_hours_start time,
  ADD COLUMN IF NOT EXISTS quiet_hours_end time;

ALTER TABLE public.notification_preferences
  ALTER COLUMN chat_mention SET DEFAULT false,
  ALTER COLUMN chat_mentions SET DEFAULT false;

UPDATE public.notification_preferences
SET chat_mentions = COALESCE(chat_mention, false),
    chat_mention = COALESCE(chat_mention, false)
WHERE chat_mentions IS DISTINCT FROM COALESCE(chat_mention, false);

CREATE OR REPLACE FUNCTION public.sync_notification_chat_mention_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.chat_mentions IS DISTINCT FROM false THEN
      NEW.chat_mention := NEW.chat_mentions;
    ELSIF NEW.chat_mention IS DISTINCT FROM false THEN
      NEW.chat_mentions := NEW.chat_mention;
    END IF;
  ELSIF NEW.chat_mentions IS DISTINCT FROM OLD.chat_mentions
    AND NEW.chat_mention IS NOT DISTINCT FROM OLD.chat_mention THEN
    NEW.chat_mention := NEW.chat_mentions;
  ELSIF NEW.chat_mention IS DISTINCT FROM OLD.chat_mention
    AND NEW.chat_mentions IS NOT DISTINCT FROM OLD.chat_mentions THEN
    NEW.chat_mentions := NEW.chat_mention;
  ELSIF NEW.chat_mentions IS DISTINCT FROM NEW.chat_mention THEN
    NEW.chat_mentions := NEW.chat_mention;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_notification_chat_mention_columns ON public.notification_preferences;
CREATE TRIGGER sync_notification_chat_mention_columns
  BEFORE INSERT OR UPDATE OF chat_mention, chat_mentions ON public.notification_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_notification_chat_mention_columns();

NOTIFY pgrst, 'reload schema';
