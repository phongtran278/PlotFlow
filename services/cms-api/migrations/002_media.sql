-- Additive, CMS staging only. Never run as runtime role or on business DB.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'plotflow_cms_staging' OR current_user <> 'plotflow_cms_staging_migrator' OR to_regnamespace('plotflow') IS NOT NULL OR NOT EXISTS(SELECT 1 FROM cms.schema_version WHERE version=1) THEN
  RAISE EXCEPTION 'CMS media migration rejected: wrong database, role or schema';
 END IF;
END $$;
CREATE TABLE cms.media_assets (
 id uuid PRIMARY KEY, name text NOT NULL CHECK(length(name) BETWEEN 1 AND 160),
 alt text NOT NULL CHECK(length(alt) BETWEEN 1 AND 240), collection text NOT NULL CHECK(length(collection) BETWEEN 1 AND 80),
 bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 3145728), width integer NOT NULL CHECK(width BETWEEN 1 AND 1920),
 height integer NOT NULL CHECK(height BETWEEN 1 AND 1920), sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
 created_by uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cms.media_schema_version(version integer PRIMARY KEY CHECK(version=1));
INSERT INTO cms.media_schema_version VALUES(1);
REVOKE ALL ON cms.media_assets,cms.media_schema_version FROM PUBLIC;
GRANT SELECT ON cms.media_assets,cms.media_schema_version TO plotflow_cms_staging_app;
GRANT INSERT ON cms.media_assets TO plotflow_cms_staging_app;
-- Immutable metadata and object IDs; no UPDATE/DELETE for the application role.
COMMIT;
