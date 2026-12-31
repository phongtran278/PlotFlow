-- Staging only. Receipts contain no editorial content or tenant metadata.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'plotflow_cms_staging' OR current_user <> 'plotflow_cms_staging_migrator'
    OR to_regnamespace('plotflow') IS NOT NULL OR to_regclass('cms.create_receipts') IS NULL THEN
  RAISE EXCEPTION 'CMS mutation receipt migration rejected: wrong database, role or schema';
 END IF;
END $$;
CREATE TABLE cms.mutation_receipts (
 actor_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 scope text NOT NULL CHECK(scope IN ('entry.edit','entry.restore','entry.publish','landing.edit','landing.restore','landing.publish','project.edit','project.transition','configuration.save')),
 request_id uuid NOT NULL,
 payload_hash text NOT NULL CHECK(payload_hash ~ '^[a-f0-9]{64}$'),
 result_version integer NOT NULL CHECK(result_version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,scope,request_id)
);
ALTER TABLE cms.mutation_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.mutation_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY mutation_actor ON cms.mutation_receipts TO plotflow_cms_staging_app
 USING(actor_id::text=current_setting('cms.mutation_actor_id',true))
 WITH CHECK(actor_id::text=current_setting('cms.mutation_actor_id',true));
REVOKE ALL ON cms.mutation_receipts FROM PUBLIC;
GRANT SELECT ON cms.mutation_receipts TO plotflow_cms_staging_app;
GRANT INSERT(actor_id,scope,request_id,payload_hash,result_version) ON cms.mutation_receipts TO plotflow_cms_staging_app;
COMMIT;
