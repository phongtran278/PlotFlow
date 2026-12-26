-- Staging-only tenant-scoped media library and quotas. Functions are the only runtime surface.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'plotflow_cms_staging'
    OR current_user <> 'plotflow_cms_staging_migrator'
    OR to_regnamespace('plotflow') IS NOT NULL
    OR to_regclass('cms.team_access_schema_version') IS NULL
    OR NOT EXISTS(SELECT 1 FROM cms.team_access_schema_version WHERE version=1) THEN
  RAISE EXCEPTION 'CMS team media migration rejected: wrong database, role or schema';
 END IF;
END $$;

CREATE TABLE cms.team_media_assets (
 id uuid PRIMARY KEY,
 team_id uuid NOT NULL REFERENCES cms.teams(id) ON DELETE RESTRICT,
 project_id uuid NOT NULL,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160),
 alt text NOT NULL CHECK(length(trim(alt)) BETWEEN 1 AND 240),
 category text NOT NULL CHECK(category IN ('masterplan','floorplan','gallery','document','other')),
 bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 3145728),
 width integer NOT NULL CHECK(width BETWEEN 1 AND 1920),
 height integer NOT NULL CHECK(height BETWEEN 1 AND 1920),
 sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),
 storage_key text NOT NULL UNIQUE CHECK(storage_key ~ '^tenants/[0-9a-f-]{36}/projects/[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'),
 created_by uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 archived_at timestamptz,
 archived_by uuid REFERENCES cms.identities(id) ON DELETE RESTRICT,
 CHECK((archived_at IS NULL)=(archived_by IS NULL)),
 CHECK(storage_key = 'tenants/'||team_id::text||'/projects/'||project_id::text||'/'||id::text||'.webp'),
 FOREIGN KEY(team_id,project_id) REFERENCES cms.team_projects(team_id,id) ON DELETE RESTRICT
);
CREATE INDEX team_media_active_project ON cms.team_media_assets(team_id,project_id,created_at DESC) WHERE archived_at IS NULL;
CREATE INDEX team_media_active_team ON cms.team_media_assets(team_id) WHERE archived_at IS NULL;

ALTER TABLE cms.team_media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.team_media_assets FORCE ROW LEVEL SECURITY;
REVOKE ALL ON cms.team_media_assets FROM PUBLIC;

CREATE TABLE cms.team_media_schema_version (version integer PRIMARY KEY CHECK(version=1));
INSERT INTO cms.team_media_schema_version(version) VALUES (1);
REVOKE ALL ON cms.team_media_schema_version FROM PUBLIC;
GRANT SELECT ON cms.team_media_schema_version TO plotflow_cms_staging_app;

CREATE FUNCTION cms.team_media_can_read(p_team uuid, p_project uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
 DECLARE a uuid;
 BEGIN
  a := nullif(current_setting('cms.config_actor_id',true),'')::uuid;
  IF a IS NULL OR nullif(current_setting('cms.config_team_id',true),'')::uuid IS DISTINCT FROM p_team THEN RETURN false; END IF;
  IF NOT EXISTS(SELECT 1 FROM cms.team_projects WHERE team_id=p_team AND id=p_project) THEN RETURN false; END IF;
  IF EXISTS(SELECT 1 FROM cms.grants WHERE identity_id=a AND scope='site' AND permission='owner' AND revoked_at IS NULL) THEN RETURN true; END IF;
  IF EXISTS(SELECT 1 FROM cms.team_memberships WHERE team_id=p_team AND identity_id=a AND role='team_admin' AND revoked_at IS NULL) THEN RETURN true; END IF;
  RETURN EXISTS(
   SELECT 1 FROM cms.team_memberships m
   JOIN cms.team_project_grants g ON g.team_id=m.team_id AND g.identity_id=m.identity_id
   WHERE m.team_id=p_team AND m.identity_id=a AND m.revoked_at IS NULL
     AND g.project_id=p_project AND g.revoked_at IS NULL
  );
 END $$;

CREATE FUNCTION cms.team_media_can_write(p_team uuid, p_project uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
 DECLARE a uuid;
 BEGIN
  a := nullif(current_setting('cms.config_actor_id',true),'')::uuid;
  IF a IS NULL OR nullif(current_setting('cms.config_team_id',true),'')::uuid IS DISTINCT FROM p_team THEN RETURN false; END IF;
  IF NOT EXISTS(SELECT 1 FROM cms.team_projects WHERE team_id=p_team AND id=p_project) THEN RETURN false; END IF;
  IF EXISTS(SELECT 1 FROM cms.grants WHERE identity_id=a AND scope='site' AND permission='owner' AND revoked_at IS NULL) THEN RETURN true; END IF;
  IF EXISTS(SELECT 1 FROM cms.team_memberships WHERE team_id=p_team AND identity_id=a AND role='team_admin' AND revoked_at IS NULL) THEN RETURN true; END IF;
  RETURN EXISTS(
   SELECT 1 FROM cms.team_memberships m
   JOIN cms.team_project_grants g ON g.team_id=m.team_id AND g.identity_id=m.identity_id
   WHERE m.team_id=p_team AND m.identity_id=a AND m.revoked_at IS NULL
     AND g.project_id=p_project AND g.role='project_admin' AND g.revoked_at IS NULL
  );
 END $$;

CREATE FUNCTION cms.team_media_list(p_team uuid, p_project uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
 DECLARE t_count integer; t_bytes bigint; p_count integer; items jsonb;
 BEGIN
  IF NOT cms.team_media_can_read(p_team,p_project) THEN RAISE EXCEPTION 'team_media_not_found'; END IF;
  SELECT count(*)::int, coalesce(sum(bytes),0)::bigint INTO t_count, t_bytes
   FROM cms.team_media_assets WHERE team_id=p_team AND archived_at IS NULL;
  SELECT count(*)::int INTO p_count
   FROM cms.team_media_assets WHERE team_id=p_team AND project_id=p_project AND archived_at IS NULL;
  SELECT coalesce(jsonb_agg(row_to_json(x)),'[]'::jsonb) INTO items FROM (
   SELECT id, team_id, project_id, name, alt, category, bytes, width, height, sha256, created_at
   FROM cms.team_media_assets
   WHERE team_id=p_team AND project_id=p_project AND archived_at IS NULL
   ORDER BY created_at DESC LIMIT 200
  ) x;
  RETURN jsonb_build_object(
   'team_id',p_team,
   'project_id',p_project,
   'can_write',cms.team_media_can_write(p_team,p_project),
   'quota',jsonb_build_object(
    'max_assets',500,
    'max_bytes',104857600,
    'max_project_assets',200,
    'team_assets',t_count,
    'team_bytes',t_bytes,
    'project_assets',p_count
   ),
   'assets',items
  );
 END $$;

CREATE FUNCTION cms.team_media_get(p_team uuid, p_project uuid, p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
 DECLARE r record;
 BEGIN
  IF NOT cms.team_media_can_read(p_team,p_project) THEN RAISE EXCEPTION 'team_media_not_found'; END IF;
  SELECT id, team_id, project_id, name, alt, category, bytes, width, height, sha256, storage_key, created_at
   INTO r FROM cms.team_media_assets
   WHERE team_id=p_team AND project_id=p_project AND id=p_id AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'media_not_found'; END IF;
  RETURN to_jsonb(r);
 END $$;

CREATE FUNCTION cms.team_media_check_upload(p_team uuid, p_project uuid, p_id uuid, p_bytes integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
 DECLARE r record; t_count integer; t_bytes bigint; p_count integer;
 BEGIN
  PERFORM 1 FROM cms.teams WHERE id=p_team FOR UPDATE;
  IF NOT cms.team_media_can_read(p_team,p_project) THEN RAISE EXCEPTION 'team_media_not_found'; END IF;
  IF NOT cms.team_media_can_write(p_team,p_project) THEN RAISE EXCEPTION 'team_media_forbidden'; END IF;
  SELECT id, team_id, project_id, name, alt, category, bytes, width, height, sha256, storage_key, created_at, archived_at
   INTO r FROM cms.team_media_assets WHERE id=p_id;
  IF FOUND THEN
   IF r.team_id <> p_team OR r.project_id <> p_project THEN RAISE EXCEPTION 'team_media_conflict'; END IF;
   IF r.archived_at IS NULL THEN
    RETURN jsonb_build_object('reused',true,'row',jsonb_build_object(
     'id',r.id,'team_id',r.team_id,'project_id',r.project_id,'name',r.name,'alt',r.alt,
     'category',r.category,'bytes',r.bytes,'width',r.width,'height',r.height,'sha256',r.sha256,'created_at',r.created_at
    ));
   END IF;
  END IF;
  SELECT count(*)::int, coalesce(sum(bytes),0)::bigint INTO t_count, t_bytes
   FROM cms.team_media_assets WHERE team_id=p_team AND archived_at IS NULL;
  SELECT count(*)::int INTO p_count
   FROM cms.team_media_assets WHERE team_id=p_team AND project_id=p_project AND archived_at IS NULL;
  IF t_count >= 500 OR t_bytes + p_bytes > 104857600 OR p_count >= 200 THEN
   RAISE EXCEPTION 'media_quota_reached';
  END IF;
  RETURN jsonb_build_object('reused',false,'archived',FOUND);
 END $$;

CREATE FUNCTION cms.team_media_commit_upload(
 p_team uuid, p_project uuid, p_id uuid, p_name text, p_alt text, p_category text,
 p_bytes integer, p_width integer, p_height integer, p_sha256 text, p_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
 DECLARE a uuid; r record;
 BEGIN
  a := nullif(current_setting('cms.config_actor_id',true),'')::uuid;
  IF NOT cms.team_media_can_write(p_team,p_project) THEN RAISE EXCEPTION 'team_media_forbidden'; END IF;
  INSERT INTO cms.team_media_assets(id,team_id,project_id,name,alt,category,bytes,width,height,sha256,storage_key,created_by)
   VALUES(p_id,p_team,p_project,trim(p_name),trim(p_alt),p_category,p_bytes,p_width,p_height,p_sha256,p_key,a)
   ON CONFLICT(id) DO UPDATE SET
    archived_at=NULL, archived_by=NULL, created_by=a, created_at=now()
    WHERE cms.team_media_assets.team_id=p_team
      AND cms.team_media_assets.project_id=p_project
      AND cms.team_media_assets.sha256=p_sha256
      AND cms.team_media_assets.archived_at IS NOT NULL
   RETURNING id, team_id, project_id, name, alt, category, bytes, width, height, sha256, created_at INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'team_media_conflict'; END IF;
  RETURN to_jsonb(r);
 END $$;

CREATE FUNCTION cms.team_media_archive(p_team uuid, p_project uuid, p_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
 DECLARE a uuid;
 BEGIN
  a := nullif(current_setting('cms.config_actor_id',true),'')::uuid;
  PERFORM 1 FROM cms.teams WHERE id=p_team FOR UPDATE;
  IF NOT cms.team_media_can_read(p_team,p_project) THEN RAISE EXCEPTION 'team_media_not_found'; END IF;
  IF NOT cms.team_media_can_write(p_team,p_project) THEN RAISE EXCEPTION 'team_media_forbidden'; END IF;
  UPDATE cms.team_media_assets SET archived_at=now(), archived_by=a
   WHERE team_id=p_team AND project_id=p_project AND id=p_id AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'media_not_found'; END IF;
  RETURN jsonb_build_object('id',p_id,'archived',true);
 END $$;

REVOKE ALL ON FUNCTION
 cms.team_media_can_read(uuid,uuid),
 cms.team_media_can_write(uuid,uuid),
 cms.team_media_list(uuid,uuid),
 cms.team_media_get(uuid,uuid,uuid),
 cms.team_media_check_upload(uuid,uuid,uuid,integer),
 cms.team_media_commit_upload(uuid,uuid,uuid,text,text,text,integer,integer,integer,text,text),
 cms.team_media_archive(uuid,uuid,uuid)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
 cms.team_media_list(uuid,uuid),
 cms.team_media_get(uuid,uuid,uuid),
 cms.team_media_check_upload(uuid,uuid,uuid,integer),
 cms.team_media_commit_upload(uuid,uuid,uuid,text,text,text,integer,integer,integer,text,text),
 cms.team_media_archive(uuid,uuid,uuid)
TO plotflow_cms_staging_app;
COMMIT;
