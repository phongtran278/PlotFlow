-- Retry receipts for existing editorial create operations; staging only.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'plotflow_cms_staging' OR current_user <> 'plotflow_cms_staging_migrator'
    OR to_regnamespace('plotflow') IS NOT NULL
    OR NOT EXISTS(SELECT 1 FROM cms.landing_schema_version WHERE version=1)
    OR to_regclass('cms.team_create_requests_unique') IS NULL
    OR to_regclass('cms.project_create_requests_unique') IS NULL THEN
  RAISE EXCEPTION 'CMS create receipt migration rejected: wrong database, role or schema';
 END IF;
END $$;
CREATE TABLE cms.create_receipts (
 actor_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 record_type text NOT NULL CHECK(record_type IN ('entry','project','landing')),
 request_id uuid NOT NULL,
 payload_hash text NOT NULL CHECK(payload_hash ~ '^[a-f0-9]{64}$'),
 entry_id uuid REFERENCES cms.entries(id) ON DELETE RESTRICT,
 project_id uuid REFERENCES cms.projects(id) ON DELETE RESTRICT,
 landing_id uuid REFERENCES cms.landing_pages(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,record_type,request_id),
 CHECK((record_type='entry' AND entry_id IS NOT NULL AND project_id IS NULL AND landing_id IS NULL)
    OR (record_type='project' AND project_id IS NOT NULL AND entry_id IS NULL AND landing_id IS NULL)
    OR (record_type='landing' AND landing_id IS NOT NULL AND entry_id IS NULL AND project_id IS NULL))
);
REVOKE ALL ON cms.create_receipts FROM PUBLIC;
GRANT SELECT ON cms.create_receipts TO plotflow_cms_staging_app;
GRANT INSERT(actor_id,record_type,request_id,payload_hash,entry_id,project_id,landing_id) ON cms.create_receipts TO plotflow_cms_staging_app;
-- Receipts are append-only; no new permission on existing tables.
COMMIT;
