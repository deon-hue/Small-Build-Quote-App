-- Undo portal-file-visibility.sql: puts the two portal functions back as they were (phase27.sql and quote-documents-portal.sql) and removes the tick columns (every choice made is lost).
-- Put the old app code back first: with this run, job photos are handed to the portal again.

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
  SELECT email INTO v_email FROM auth.users WHERE id = auth.uid();
  IF v_email IS NULL THEN RETURN '[]'::JSON; END IF;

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
      'created_at',   a.created_at
    )
    ORDER BY a.created_at ASC
  ) INTO v_result
  FROM job_attachments a
  WHERE a.job_id = p_job_id AND a.user_id = v_admin_id;

  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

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
      'created_at',   d.uploaded_at
    )
    ORDER BY d.uploaded_at ASC
  ) INTO v_result
  FROM quote_documents d
  WHERE d.quote_id = p_quote_id::text AND d.user_id = v_owner_id;

  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

ALTER TABLE public.job_attachments DROP COLUMN IF EXISTS show_to_client;
ALTER TABLE public.quote_documents DROP COLUMN IF EXISTS show_to_client;

NOTIFY pgrst, 'reload schema';
