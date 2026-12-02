-- Restore the relationship required by PostgREST for class enrollment queries.
-- Some earlier migrations created class_enrollments.class_id without a foreign key.

DO $$
BEGIN
  IF to_regclass('public.class_enrollments') IS NOT NULL
    AND to_regclass('public.classes') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conrelid = 'public.class_enrollments'::regclass
        AND contype = 'f'
        AND conkey = ARRAY[
          (SELECT attnum
           FROM pg_attribute
           WHERE attrelid = 'public.class_enrollments'::regclass
             AND attname = 'class_id'
             AND NOT attisdropped)
        ]::smallint[]
        AND confrelid = 'public.classes'::regclass
    ) THEN
    ALTER TABLE public.class_enrollments
      ADD CONSTRAINT class_enrollments_class_id_fkey
      FOREIGN KEY (class_id) REFERENCES public.classes(id)
      ON DELETE CASCADE
      NOT VALID;
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';