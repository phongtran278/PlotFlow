-- Retry tokens only; preserve existing data, roles and tenant boundaries.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'plotflow_cms_staging' OR current_user <> 'plotflow_cms_staging_migrator'
    OR to_regnamespace('plotflow') IS NOT NULL
    OR NOT EXISTS(SELECT 1 FROM cms.configuration_schema_version WHERE version=1) THEN
  RAISE EXCEPTION 'CMS configuration retry migration rejected: wrong database, role or schema';
 END IF;
END $$;
ALTER TABLE cms.teams ADD COLUMN create_request_id uuid;
ALTER TABLE cms.team_projects ADD COLUMN create_request_id uuid;
CREATE UNIQUE INDEX team_create_requests_unique ON cms.teams(created_by,create_request_id);
CREATE UNIQUE INDEX project_create_requests_unique ON cms.team_projects(team_id,created_by,create_request_id);
GRANT INSERT(create_request_id) ON cms.teams,cms.team_projects TO plotflow_cms_staging_app;
COMMIT;
