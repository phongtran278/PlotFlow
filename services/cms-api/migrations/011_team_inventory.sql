-- Staging-only versioned inventory snapshots; no engine or legacy writes.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'plotflow_cms_staging' OR current_user<>'plotflow_cms_staging_migrator'
 OR to_regnamespace('plotflow') IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM cms.configuration_schema_version WHERE version=1) THEN
 RAISE EXCEPTION 'CMS inventory migration rejected: wrong database, role or schema';
 END IF;
END $$;
CREATE TABLE cms.team_inventory_revisions (
 team_id uuid NOT NULL,
 project_id uuid NOT NULL,
 inventory_id text NOT NULL CHECK(inventory_id ~ '^[a-z][a-z0-9_]{0,47}$'),
 version integer NOT NULL CHECK(version>0),
 configuration_version integer NOT NULL CHECK(configuration_version>0),
 csv text NOT NULL CHECK(octet_length(csv) BETWEEN 1 AND 524288),
 row_count integer NOT NULL CHECK(row_count BETWEEN 1 AND 2000),
 actor_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(team_id,project_id,inventory_id,version),
 FOREIGN KEY(team_id,project_id,configuration_version) REFERENCES cms.team_config_revisions(team_id,project_id,version) ON DELETE RESTRICT
);
ALTER TABLE cms.team_inventory_revisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY inventory_read ON cms.team_inventory_revisions FOR SELECT TO plotflow_cms_staging_app
 USING(team_id=cms.config_team() AND cms.config_project_role(team_id,project_id) IS NOT NULL);
CREATE POLICY inventory_append ON cms.team_inventory_revisions FOR INSERT TO plotflow_cms_staging_app
 WITH CHECK(team_id=cms.config_team() AND actor_id=cms.config_actor() AND cms.config_project_role(team_id,project_id)='project_admin');
REVOKE ALL ON cms.team_inventory_revisions FROM PUBLIC;
GRANT SELECT ON cms.team_inventory_revisions TO plotflow_cms_staging_app;
GRANT INSERT(team_id,project_id,inventory_id,version,configuration_version,csv,row_count,actor_id) ON cms.team_inventory_revisions TO plotflow_cms_staging_app;
COMMIT;
