BEGIN;

-- Question length constraints keep stored content within the validated limits.
ALTER TABLE public.questions
  ADD CONSTRAINT questions_text_length_check
    CHECK (char_length(btrim(text)) BETWEEN 1 AND 200),
  ADD CONSTRAINT questions_options_length_check
    CHECK (
      char_length(btrim(options ->> 0)) BETWEEN 1 AND 80
      AND char_length(btrim(options ->> 1)) BETWEEN 1 AND 80
      AND char_length(btrim(options ->> 2)) BETWEEN 1 AND 80
      AND char_length(btrim(options ->> 3)) BETWEEN 1 AND 80
    );

-- Revoking execution prevents client roles from invoking an event trigger function.
DO $$
DECLARE
  function_return_type oid;
BEGIN
  SELECT p.prorettype
  INTO function_return_type
  FROM pg_proc AS p
  JOIN pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'rls_auto_enable'
    AND p.pronargs = 0;

  IF NOT FOUND THEN
    RAISE NOTICE 'public.rls_auto_enable() was not found; no privileges changed.';
  ELSIF function_return_type = 'event_trigger'::regtype THEN
    REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
  ELSE
    RAISE NOTICE 'public.rls_auto_enable() was found with return type %, not event_trigger; no privileges changed.',
      function_return_type::regtype;
  END IF;
END;
$$;

-- Verify the constraints and effective client execution privileges before commit.
DO $$
DECLARE
  function_oid oid;
  function_return_type oid;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.questions'::regclass
      AND conname = 'questions_text_length_check'
  ) THEN
    RAISE EXCEPTION 'questions_text_length_check is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.questions'::regclass
      AND conname = 'questions_options_length_check'
  ) THEN
    RAISE EXCEPTION 'questions_options_length_check is missing';
  END IF;

  SELECT p.oid, p.prorettype
  INTO function_oid, function_return_type
  FROM pg_proc AS p
  JOIN pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'rls_auto_enable'
    AND p.pronargs = 0;

  IF FOUND AND function_return_type = 'event_trigger'::regtype THEN
    -- PUBLIC grants apply to both client roles and are reflected in these checks.
    IF has_function_privilege('anon', function_oid, 'EXECUTE')
      OR has_function_privilege('authenticated', function_oid, 'EXECUTE')
    THEN
      RAISE EXCEPTION 'client roles or PUBLIC still have EXECUTE on public.rls_auto_enable()';
    END IF;
  END IF;
END;
$$;

COMMIT;