-- Interactive service schema fixes:
-- 1) Add media fields used by room creation UI
-- 2) Align service chat tables with runtime IDs and moderation payloads

ALTER TABLE public.interactive_service_rooms
  ADD COLUMN IF NOT EXISTS event_poster text,
  ADD COLUMN IF NOT EXISTS room_banner text;

ALTER TABLE public.service_chat_bans
  ADD COLUMN IF NOT EXISTS nickname text,
  ADD COLUMN IF NOT EXISTS ban_type text,
  ADD COLUMN IF NOT EXISTS banned_by_nickname text,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

ALTER TABLE public.service_chat_bans
  ALTER COLUMN ban_type SET DEFAULT 'permanent';

DO $$
DECLARE
  conname text;
BEGIN
  -- service_chat_messages.sender_id is generated client-side as a string key,
  -- so it should be text rather than uuid.
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'service_chat_messages'
      AND column_name = 'sender_id'
      AND udt_name = 'uuid'
  ) THEN
    FOR conname IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
      WHERE n.nspname = 'public'
        AND t.relname = 'service_chat_messages'
        AND c.contype = 'f'
        AND a.attname = 'sender_id'
    LOOP
      EXECUTE format('ALTER TABLE public.service_chat_messages DROP CONSTRAINT IF EXISTS %I', conname);
    END LOOP;

    ALTER TABLE public.service_chat_messages
      ALTER COLUMN sender_id TYPE text USING sender_id::text;
  END IF;

  -- service_chat_bans stores client-side sender keys as well.
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'service_chat_bans'
      AND column_name = 'user_id'
      AND udt_name = 'uuid'
  ) THEN
    FOR conname IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
      WHERE n.nspname = 'public'
        AND t.relname = 'service_chat_bans'
        AND c.contype = 'f'
        AND a.attname = 'user_id'
    LOOP
      EXECUTE format('ALTER TABLE public.service_chat_bans DROP CONSTRAINT IF EXISTS %I', conname);
    END LOOP;

    ALTER TABLE public.service_chat_bans
      ALTER COLUMN user_id TYPE text USING user_id::text;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'service_chat_bans'
      AND column_name = 'banned_by'
      AND udt_name = 'uuid'
  ) THEN
    FOR conname IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
      WHERE n.nspname = 'public'
        AND t.relname = 'service_chat_bans'
        AND c.contype = 'f'
        AND a.attname = 'banned_by'
    LOOP
      EXECUTE format('ALTER TABLE public.service_chat_bans DROP CONSTRAINT IF EXISTS %I', conname);
    END LOOP;

    ALTER TABLE public.service_chat_bans
      ALTER COLUMN banned_by TYPE text USING banned_by::text;
  END IF;
END $$;