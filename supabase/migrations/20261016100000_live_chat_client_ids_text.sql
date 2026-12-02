DO $$
DECLARE
  target record;
  conname text;
BEGIN
  FOR target IN
    SELECT *
    FROM (VALUES
      ('chat_messages', 'sender_id'),
      ('chat_messages', 'deleted_by'),
      ('chat_bans', 'banned_user_id'),
      ('chat_bans', 'banned_by')
    ) AS client_id_columns(table_name, column_name)
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = target.table_name
        AND column_name = target.column_name
        AND udt_name = 'uuid'
    ) THEN
      FOR conname IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
        WHERE n.nspname = 'public'
          AND t.relname = target.table_name
          AND c.contype = 'f'
          AND a.attname = target.column_name
      LOOP
        EXECUTE format(
          'ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I',
          target.table_name,
          conname
        );
      END LOOP;

      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN %I TYPE text USING %I::text',
        target.table_name,
        target.column_name,
        target.column_name
      );
    END IF;
  END LOOP;
END $$;