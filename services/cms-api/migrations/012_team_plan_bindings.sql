-- Staging-only private floorplan bindings. No legacy geometry writes.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'plotflow_cms_staging' OR current_user<>'plotflow_cms_staging_migrator'
 OR to_regnamespace('plotflow') IS NOT NULL
 OR to_regclass('cms.team_inventory_revisions') IS NULL OR to_regclass('cms.team_media_assets') IS NULL THEN
 RAISE EXCEPTION 'CMS plan migration rejected: wrong database, role or schema';
 END IF;
END $$;
ALTER TABLE cms.team_media_assets ADD CONSTRAINT team_media_binding_scope UNIQUE(team_id,project_id,id);
CREATE TABLE cms.team_plan_revisions (
 team_id uuid NOT NULL, project_id uuid NOT NULL, inventory_id text NOT NULL,
 inventory_version integer NOT NULL, scope_key text NOT NULL CHECK(scope_key ~ '^[0-9a-f]{64}$'),
 version integer NOT NULL CHECK(version BETWEEN 1 AND 50),
 asset_id uuid NOT NULL,
 pins jsonb NOT NULL CHECK(jsonb_typeof(pins)='array' AND jsonb_array_length(pins)<=2000 AND octet_length(pins::text)<=1048576),
 actor_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(team_id,project_id,inventory_id,inventory_version,scope_key,version),
 FOREIGN KEY(team_id,project_id,asset_id) REFERENCES cms.team_media_assets(team_id,project_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(team_id,project_id,inventory_id,inventory_version) REFERENCES cms.team_inventory_revisions(team_id,project_id,inventory_id,version) ON DELETE RESTRICT
);
ALTER TABLE cms.team_plan_revisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY plan_read ON cms.team_plan_revisions FOR SELECT TO plotflow_cms_staging_app
 USING(team_id=cms.config_team() AND cms.config_project_role(team_id,project_id) IS NOT NULL);
CREATE POLICY plan_append ON cms.team_plan_revisions FOR INSERT TO plotflow_cms_staging_app
 WITH CHECK(team_id=cms.config_team() AND actor_id=cms.config_actor() AND cms.config_project_role(team_id,project_id)='project_admin');
REVOKE ALL ON cms.team_plan_revisions FROM PUBLIC;
GRANT SELECT ON cms.team_plan_revisions TO plotflow_cms_staging_app;
GRANT INSERT(team_id,project_id,inventory_id,inventory_version,scope_key,version,asset_id,pins,actor_id) ON cms.team_plan_revisions TO plotflow_cms_staging_app;
COMMIT;
