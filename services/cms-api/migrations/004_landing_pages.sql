-- Additive CMS-only migration; no Engine interactions.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'plotflow_cms_staging' OR current_user <> 'plotflow_cms_staging_migrator' OR to_regnamespace('plotflow') IS NOT NULL OR NOT EXISTS(SELECT 1 FROM cms.project_schema_version WHERE version=1) OR NOT EXISTS(SELECT 1 FROM cms.media_schema_version WHERE version=1) THEN
  RAISE EXCEPTION 'CMS landing migration rejected';
 END IF;
END $$;
CREATE TABLE cms.landing_pages(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES cms.projects(id) ON DELETE RESTRICT,
 locale text NOT NULL CHECK(locale IN ('vi','en')), draft jsonb NOT NULL CHECK(jsonb_typeof(draft)='object'),
 lock_version integer NOT NULL DEFAULT 1 CHECK(lock_version>0), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(project_id,locale)
);
CREATE TABLE cms.landing_events(
 page_id uuid NOT NULL REFERENCES cms.landing_pages(id) ON DELETE RESTRICT, version integer NOT NULL CHECK(version>0),
 actor_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT, action text NOT NULL CHECK(action IN ('create','edit','restore','publish','unpublish')),
 snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(page_id,version)
);
CREATE TABLE cms.public_landings(
 page_id uuid PRIMARY KEY REFERENCES cms.landing_pages(id) ON DELETE RESTRICT,
 slug text NOT NULL CHECK(length(slug)<=100 AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'), locale text NOT NULL CHECK(locale IN ('vi','en')),
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'), published_version integer NOT NULL CHECK(published_version>0),
 published_at timestamptz NOT NULL DEFAULT now(), UNIQUE(slug,locale)
);
CREATE TABLE cms.landing_schema_version(version integer PRIMARY KEY CHECK(version=1));
INSERT INTO cms.landing_schema_version VALUES(1);
REVOKE ALL ON cms.landing_pages,cms.landing_events,cms.public_landings,cms.landing_schema_version FROM PUBLIC;
GRANT SELECT ON cms.landing_pages,cms.landing_events,cms.public_landings,cms.landing_schema_version TO plotflow_cms_staging_app;
GRANT INSERT(project_id,locale,draft),UPDATE(draft,lock_version,updated_at) ON cms.landing_pages TO plotflow_cms_staging_app;
GRANT INSERT ON cms.landing_events TO plotflow_cms_staging_app;
GRANT INSERT,UPDATE(payload,published_version,published_at),DELETE ON cms.public_landings TO plotflow_cms_staging_app;
ALTER TABLE cms.landing_pages ENABLE ROW LEVEL SECURITY;
CREATE POLICY landing_read ON cms.landing_pages FOR SELECT TO plotflow_cms_staging_app USING (EXISTS(SELECT 1 FROM cms.projects p WHERE p.id=project_id AND NOT p.managed_existing));
CREATE POLICY landing_create ON cms.landing_pages FOR INSERT TO plotflow_cms_staging_app WITH CHECK (EXISTS(SELECT 1 FROM cms.projects p WHERE p.id=project_id AND NOT p.managed_existing AND p.lifecycle<>'archived'));
CREATE POLICY landing_edit ON cms.landing_pages FOR UPDATE TO plotflow_cms_staging_app USING (EXISTS(SELECT 1 FROM cms.projects p WHERE p.id=project_id AND NOT p.managed_existing AND p.lifecycle<>'archived')) WITH CHECK (EXISTS(SELECT 1 FROM cms.projects p WHERE p.id=project_id AND NOT p.managed_existing AND p.lifecycle<>'archived'));
ALTER TABLE cms.public_landings ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_landing_read ON cms.public_landings FOR SELECT TO plotflow_cms_staging_app USING(true);
CREATE POLICY public_landing_insert ON cms.public_landings FOR INSERT TO plotflow_cms_staging_app WITH CHECK(EXISTS(SELECT 1 FROM cms.landing_pages l JOIN cms.projects p ON p.id=l.project_id WHERE l.id=page_id AND p.slug=public_landings.slug AND l.locale=public_landings.locale AND NOT p.managed_existing AND p.lifecycle='active'));
CREATE POLICY public_landing_update ON cms.public_landings FOR UPDATE TO plotflow_cms_staging_app USING(true) WITH CHECK(EXISTS(SELECT 1 FROM cms.landing_pages l JOIN cms.projects p ON p.id=l.project_id WHERE l.id=page_id AND p.slug=public_landings.slug AND l.locale=public_landings.locale AND NOT p.managed_existing AND p.lifecycle='active'));
CREATE POLICY public_landing_remove ON cms.public_landings FOR DELETE TO plotflow_cms_staging_app USING(true);
COMMIT;
