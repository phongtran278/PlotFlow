-- Additive CMS staging migration. No Engine schema access or runtime DDL.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'plotflow_cms_staging' OR current_user <> 'plotflow_cms_staging_migrator' OR to_regnamespace('plotflow') IS NOT NULL OR NOT EXISTS(SELECT 1 FROM cms.schema_version WHERE version=1) OR NOT EXISTS(SELECT 1 FROM cms.media_schema_version WHERE version=1) THEN
  RAISE EXCEPTION 'CMS project migration rejected: wrong database, role or schema';
 END IF;
END $$;
CREATE TABLE cms.projects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE CHECK(length(slug) BETWEEN 1 AND 100 AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 code text NOT NULL UNIQUE CHECK(code ~ '^[A-Z0-9][A-Z0-9-]{0,15}$'),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 160),
 developer text NOT NULL CHECK(length(developer)<=160), location text NOT NULL CHECK(length(location)<=160),
 description text NOT NULL CHECK(length(description)<=2000), brand_color text NOT NULL CHECK(brand_color ~ '^#[0-9A-Fa-f]{6}$'),
 lifecycle text NOT NULL DEFAULT 'draft' CHECK(lifecycle IN ('draft','active','archived')),
 engine_project_id text UNIQUE CHECK(engine_project_id IS NULL OR engine_project_id=slug),
 managed_existing boolean NOT NULL DEFAULT false CHECK(managed_existing=(engine_project_id IS NOT NULL)),
 lock_version integer NOT NULL DEFAULT 1 CHECK(lock_version>0),
 created_by uuid REFERENCES cms.identities(id) ON DELETE RESTRICT, updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(managed_existing OR created_by IS NOT NULL)
);
INSERT INTO cms.projects(id,slug,code,name,developer,location,description,brand_color,lifecycle,engine_project_id,managed_existing) VALUES
 ('00000000-0000-4000-8000-000000000041','vinhomes-saigon-park','VSP','Vinhomes Saigon Park','Vinhomes','Xuân Thới Sơn, TP.HCM','','#57735D','active','vinhomes-saigon-park',true),
 ('00000000-0000-4000-8000-000000000042','vinhomes-green-paradise','VGP','Vinhomes Green Paradise','Vinhomes','Cần Giờ, TP.HCM','','#57735D','active','vinhomes-green-paradise',true);
CREATE TABLE cms.project_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES cms.projects(id) ON DELETE RESTRICT,
 actor_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 action text NOT NULL CHECK(action IN ('create','edit','activate','archive','restore')),
 version integer NOT NULL CHECK(version>0), snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(project_id,version)
);
CREATE TABLE cms.project_schema_version(version integer PRIMARY KEY CHECK(version=1));
INSERT INTO cms.project_schema_version VALUES(1);
REVOKE ALL ON cms.projects,cms.project_events,cms.project_schema_version FROM PUBLIC;
GRANT SELECT ON cms.projects,cms.project_events,cms.project_schema_version TO plotflow_cms_staging_app;
GRANT INSERT(slug,code,name,developer,location,description,brand_color,created_by) ON cms.projects TO plotflow_cms_staging_app;
GRANT UPDATE(name,developer,location,description,brand_color,lifecycle,lock_version,updated_at) ON cms.projects TO plotflow_cms_staging_app;
GRANT INSERT ON cms.project_events TO plotflow_cms_staging_app;
-- RLS is defense in depth: protected rows can be read but never mutated by runtime.
ALTER TABLE cms.projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY projects_read ON cms.projects FOR SELECT TO plotflow_cms_staging_app USING(true);
CREATE POLICY projects_create ON cms.projects FOR INSERT TO plotflow_cms_staging_app WITH CHECK(NOT managed_existing AND engine_project_id IS NULL AND lifecycle='draft');
CREATE POLICY projects_update ON cms.projects FOR UPDATE TO plotflow_cms_staging_app USING(NOT managed_existing) WITH CHECK(NOT managed_existing AND engine_project_id IS NULL);
COMMIT;
