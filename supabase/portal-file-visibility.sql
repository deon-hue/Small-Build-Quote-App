-- portal-file-visibility.sql: the builder chooses which job and quote files a client can see ("Client can see" tick), and the portal only ever receives those.
-- Run in the Supabase SQL Editor: staging first, then live, BEFORE the code goes live. Safe to run again. Undo: portal-file-visibility-undo.sql
--
-- The tick is show_to_client: true = the client sees it, false = they do not, empty = where the file starts (plans and written documents yes; photos and other pictures no).
-- Files that are ALREADY there keep exactly what the client sees today: job plans and documents ticked, job photos not; every quote file ticked.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'job_attachments' AND column_name = 'show_to_client') THEN
    ALTER TABLE public.job_attachments ADD COLUMN show_to_client boolean;
    UPDATE public.job_attachments SET show_to_client = (category IS DISTINCT FROM 'photo') WHERE category IS DISTINCT FROM 'contract';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'quote_documents' AND column_name = 'show_to_client') THEN
    ALTER TABLE public.quote_documents ADD COLUMN show_to_client boolean;
    UPDATE public.quote_documents SET show_to_client = true;
  END IF;
END $$;

-- A job's files for the signed-in portal customer: only the ticked ones, never a contract (contracts have their own tab). Same access check as before (phase27.sql).
CREATE OR REPLACE FUNCTION get_job_attachments_for_portal(p_job_id UUID)
RETURNS JSON
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email    TEXT;
  v_admin_id UUID;
  v_result   JSON;
BEGIN
  -- Identify the portal customer
  SELECT email INTO v_email FROM auth.users WHERE id = auth.uid();
  IF v_email IS NULL THEN RETURN '[]'::JSON; END IF;

  -- Verify this customer has access to the job (same logic as get_portal_data)
  SELECT j.user_id INTO v_admin_id
  FROM jobs j
  WHERE j.id = p_job_id
    AND EXISTS (
      SELECT 1 FROM clients c
      WHERE c.user_id = j.user_id
        AND LOWER(c.email) = LOWER(v_email)
        AND (
          LOWER(j.client) = LOWER(c.name)
          OR LOWER(j.client) = LOWER(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')))
          OR (c.last_name IS NOT NULL AND c.last_name <> ''
              AND LOWER(j.client) LIKE '%' || LOWER(c.last_name) || '%')
        )
    )
  LIMIT 1;

  IF v_admin_id IS NULL THEN RETURN '[]'::JSON; END IF;

  SELECT json_agg(
    json_build_object(
      'id',           a.id,
      'file_name',    a.file_name,
      'storage_path', a.storage_path,
      'mime_type',    a.mime_type,
      'file_size',    a.file_size,
      'category',     a.category,
      'label',        a.label,
      'created_at',   a.created_at,
      'shown',        true
    )
    ORDER BY a.created_at ASC
  ) INTO v_result
  FROM job_attachments a
  WHERE a.job_id = p_job_id AND a.user_id = v_admin_id
    AND a.category IS DISTINCT FROM 'contract'
    AND COALESCE(a.show_to_client, a.category = 'plan' OR (a.category IS DISTINCT FROM 'photo' AND COALESCE(a.mime_type, '') NOT LIKE 'image/%'));

  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

GRANT EXECUTE ON FUNCTION get_job_attachments_for_portal(UUID) TO authenticated;

-- A quote's files for the signed-in portal customer: only the ticked ones. Same access check as before (quote-documents-portal.sql).
CREATE OR REPLACE FUNCTION get_quote_documents_for_portal(p_quote_id UUID)
RETURNS JSON
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner_id UUID;
  v_result   JSON;
BEGIN
  IF NOT quote_belongs_to_portal_user(p_quote_id) THEN
    RETURN '[]'::JSON;
  END IF;

  SELECT user_id INTO v_owner_id FROM quotes WHERE id = p_quote_id;
  IF v_owner_id IS NULL THEN RETURN '[]'::JSON; END IF;

  SELECT json_agg(
    json_build_object(
      'id',           d.id,
      'file_name',    d.filename,
      'storage_path', d.storage_path,
      'mime_type',    d.mime_type,
      'file_size',    d.file_size,
      'category',     COALESCE(d.category, 'document'),
      'label',        d.label,
      'created_at',   d.uploaded_at,
      'shown',        true
    )
    ORDER BY d.uploaded_at ASC
  ) INTO v_result
  FROM quote_documents d
  WHERE d.quote_id = p_quote_id::text AND d.user_id = v_owner_id
    AND COALESCE(d.show_to_client, d.category = 'plan' OR (d.category IS DISTINCT FROM 'photo' AND COALESCE(d.mime_type, '') NOT LIKE 'image/%'));

  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

GRANT EXECUTE ON FUNCTION get_quote_documents_for_portal(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
