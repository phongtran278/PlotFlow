-- Phase 06B: isolated tenant configuration drafts; never run on Engine or production.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'plotflow_cms_staging' OR current_user <> 'plotflow_cms_staging_migrator'
    OR to_regnamespace('plotflow') IS NOT NULL
    OR NOT EXISTS(SELECT 1 FROM cms.landing_schema_version WHERE version=1) THEN
  RAISE EXCEPTION 'CMS configuration migration rejected: wrong database, role or schema';
 END IF;
END $$;

-- Independent from the legacy editorial catalog: no global editor grant grants
-- tenant membership; no tenant membership grants Blog, Media or Pages rights.
CREATE TABLE cms.teams (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 120),
 created_by uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cms.team_memberships (
 team_id uuid NOT NULL REFERENCES cms.teams(id) ON DELETE RESTRICT,
 identity_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 role text NOT NULL CHECK(role IN ('team_admin','member')),
 granted_by uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 revoked_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(team_id,identity_id)
);
CREATE INDEX team_memberships_identity ON cms.team_memberships(identity_id,team_id) WHERE revoked_at IS NULL;
CREATE TABLE cms.team_projects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 team_id uuid NOT NULL REFERENCES cms.teams(id) ON DELETE RESTRICT,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 160),
 code text NOT NULL CHECK(code ~ '^[A-Z0-9][A-Z0-9-]{0,15}$'),
 kind text NOT NULL CHECK(kind IN ('low-rise','high-rise')),
 lock_version integer NOT NULL DEFAULT 1 CHECK(lock_version>0),
 created_by uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(team_id,code), UNIQUE(team_id,id), UNIQUE(team_id,id,kind)
);
CREATE TABLE cms.team_project_grants (
 team_id uuid NOT NULL,
 project_id uuid NOT NULL,
 identity_id uuid NOT NULL,
 role text NOT NULL CHECK(role IN ('project_admin','designer','viewer')),
 granted_by uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 revoked_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(team_id,project_id,identity_id),
 FOREIGN KEY(team_id,project_id) REFERENCES cms.team_projects(team_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(team_id,identity_id) REFERENCES cms.team_memberships(team_id,identity_id) ON DELETE RESTRICT
);
CREATE TABLE cms.team_config_revisions (
 team_id uuid NOT NULL,
 project_id uuid NOT NULL,
 kind text NOT NULL,
 version integer NOT NULL CHECK(version>0),
 schema_version integer NOT NULL DEFAULT 1 CHECK(schema_version=1),
 draft jsonb NOT NULL CHECK(jsonb_typeof(draft)='object' AND octet_length(draft::text)<=65536
   AND COALESCE(draft->>'schemaVersion'='1',false)
   AND COALESCE(draft#>>'{topology,kind}'=kind,false)),
 actor_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 action text NOT NULL CHECK(action IN ('create','edit','restore')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(team_id,project_id,version),
 FOREIGN KEY(team_id,project_id,kind) REFERENCES cms.team_projects(team_id,id,kind) ON DELETE RESTRICT
);
-- Current pointer and snapshot must commit together; the FK is deferred
-- because both new project and first revision are inserted in one transaction.
ALTER TABLE cms.team_projects ADD CONSTRAINT configuration_current_revision
 FOREIGN KEY(team_id,id,lock_version) REFERENCES cms.team_config_revisions(team_id,project_id,version)
 DEFERRABLE INITIALLY DEFERRED;

-- Request-scoped settings are set only by the trusted API after verifying
-- Access identity and resolving it server-side. This is defense in depth
-- against missing tenant predicates, not a boundary against a stolen DB role.
CREATE FUNCTION cms.config_actor() RETURNS uuid LANGUAGE sql STABLE
 SET search_path=pg_catalog AS $$
 SELECT NULLIF(current_setting('cms.config_actor_id',true),'')::uuid
$$;
CREATE FUNCTION cms.config_team() RETURNS uuid LANGUAGE sql STABLE
 SET search_path=pg_catalog AS $$
 SELECT NULLIF(current_setting('cms.config_team_id',true),'')::uuid
$$;
CREATE FUNCTION cms.config_platform_owner() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path=pg_catalog,cms AS $$
 SELECT EXISTS(SELECT FROM cms.grants g WHERE g.identity_id=cms.config_actor() AND g.scope='site'
   AND g.permission='owner' AND g.revoked_at IS NULL)
$$;
CREATE FUNCTION cms.config_team_role(target_team uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path=pg_catalog,cms AS $$
 SELECT role FROM cms.team_memberships WHERE team_id=target_team AND identity_id=cms.config_actor() AND revoked_at IS NULL
$$;
CREATE FUNCTION cms.config_project_role(target_team uuid,target_project uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path=pg_catalog,cms AS $$
 SELECT CASE
   WHEN cms.config_platform_owner() OR cms.config_team_role(target_team)='team_admin' THEN 'project_admin'
   WHEN cms.config_team_role(target_team)='member' THEN (
     SELECT role FROM cms.team_project_grants WHERE team_id=target_team AND project_id=target_project
     AND identity_id=cms.config_actor() AND revoked_at IS NULL)
   ELSE NULL END
$$;
REVOKE ALL ON FUNCTION cms.config_actor(),cms.config_team(),cms.config_platform_owner(),
 cms.config_team_role(uuid),cms.config_project_role(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cms.config_actor(),cms.config_team(),cms.config_platform_owner(),
 cms.config_team_role(uuid),cms.config_project_role(uuid,uuid) TO plotflow_cms_staging_app;

ALTER TABLE cms.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.team_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.team_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.team_project_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.team_config_revisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY team_read ON cms.teams FOR SELECT TO plotflow_cms_staging_app
 USING(cms.config_platform_owner() OR cms.config_team_role(id) IS NOT NULL);
CREATE POLICY team_create ON cms.teams FOR INSERT TO plotflow_cms_staging_app
 WITH CHECK(cms.config_platform_owner() AND created_by=cms.config_actor());
-- Only the platform owner can bootstrap their own membership when creating
-- a team; external invites/grant changes are intentionally not exposed here.
CREATE POLICY team_bootstrap ON cms.team_memberships FOR INSERT TO plotflow_cms_staging_app
 WITH CHECK(cms.config_platform_owner() AND team_id=cms.config_team() AND identity_id=cms.config_actor()
   AND granted_by=cms.config_actor() AND role='team_admin' AND revoked_at IS NULL);
CREATE POLICY project_read ON cms.team_projects FOR SELECT TO plotflow_cms_staging_app
 USING(team_id=cms.config_team() AND cms.config_project_role(team_id,id) IS NOT NULL);
CREATE POLICY project_create ON cms.team_projects FOR INSERT TO plotflow_cms_staging_app
 WITH CHECK(team_id=cms.config_team() AND created_by=cms.config_actor() AND lock_version=1
   AND (cms.config_platform_owner() OR cms.config_team_role(team_id)='team_admin'));
CREATE POLICY project_update ON cms.team_projects FOR UPDATE TO plotflow_cms_staging_app
 USING(team_id=cms.config_team() AND cms.config_project_role(team_id,id)='project_admin')
 WITH CHECK(team_id=cms.config_team() AND cms.config_project_role(team_id,id)='project_admin');
CREATE POLICY revision_read ON cms.team_config_revisions FOR SELECT TO plotflow_cms_staging_app
 USING(team_id=cms.config_team() AND cms.config_project_role(team_id,project_id) IS NOT NULL);
CREATE POLICY revision_append ON cms.team_config_revisions FOR INSERT TO plotflow_cms_staging_app
 WITH CHECK(team_id=cms.config_team() AND actor_id=cms.config_actor()
   AND cms.config_project_role(team_id,project_id)='project_admin');

CREATE TABLE cms.configuration_schema_version(version integer PRIMARY KEY CHECK(version=1));
INSERT INTO cms.configuration_schema_version VALUES(1);
REVOKE ALL ON cms.teams,cms.team_memberships,cms.team_projects,cms.team_project_grants,
 cms.team_config_revisions,cms.configuration_schema_version FROM PUBLIC;
GRANT SELECT ON cms.teams,cms.team_projects,cms.team_config_revisions,cms.configuration_schema_version TO plotflow_cms_staging_app;
GRANT INSERT(name,created_by) ON cms.teams TO plotflow_cms_staging_app;
GRANT INSERT(team_id,identity_id,role,granted_by) ON cms.team_memberships TO plotflow_cms_staging_app;
GRANT INSERT(team_id,name,code,kind,created_by) ON cms.team_projects TO plotflow_cms_staging_app;
GRANT UPDATE(lock_version,updated_at) ON cms.team_projects TO plotflow_cms_staging_app;
GRANT INSERT(team_id,project_id,kind,version,draft,actor_id,action) ON cms.team_config_revisions TO plotflow_cms_staging_app;
-- No runtime SELECT of raw membership/grant tables, no grant mutation,
-- no revision updates/deletes, no activation, no write to legacy tables.
COMMIT;
