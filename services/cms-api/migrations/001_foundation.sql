-- CMS staging only. Run as the dedicated migration owner, never as State API role.
BEGIN;
DO $$ BEGIN
  IF current_database() <> 'plotflow_cms_staging'
     OR current_user <> 'plotflow_cms_staging_migrator'
     OR to_regnamespace('plotflow') IS NOT NULL THEN
    RAISE EXCEPTION 'CMS migration rejected: wrong database, role, or business schema';
  END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS cms AUTHORIZATION plotflow_cms_staging_migrator;
REVOKE ALL ON SCHEMA cms FROM PUBLIC;
CREATE TABLE cms.schema_version (version integer PRIMARY KEY CHECK(version=1));
INSERT INTO cms.schema_version VALUES(1);
CREATE TABLE cms.identities (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), issuer text NOT NULL, subject text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(issuer,subject)
);
CREATE TABLE cms.grants (
 identity_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 scope text NOT NULL DEFAULT 'site' CHECK(scope='site'), permission text NOT NULL CHECK(permission IN ('owner','editor','publisher')),
 revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(identity_id,scope,permission)
);
CREATE TABLE cms.entries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL CHECK(length(slug)<=100 AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 locale text NOT NULL CHECK(locale IN ('vi','en')), type text NOT NULL DEFAULT 'post' CHECK(type='post'),
 draft_revision_id uuid, published_revision_id uuid, lock_version integer NOT NULL DEFAULT 1 CHECK(lock_version>0),
 created_by uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(type,locale,slug)
);
CREATE TABLE cms.revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_id uuid NOT NULL REFERENCES cms.entries(id) ON DELETE RESTRICT,
 revision_no integer NOT NULL CHECK(revision_no>0), schema_version integer NOT NULL DEFAULT 1 CHECK(schema_version=1),
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 160), body jsonb NOT NULL CHECK(jsonb_typeof(body)='array' AND jsonb_array_length(body)<=100 AND octet_length(body::text)<=32768),
 author_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(entry_id,revision_no), UNIQUE(entry_id,id)
);
ALTER TABLE cms.entries ADD CONSTRAINT draft_belongs_to_entry FOREIGN KEY(id,draft_revision_id) REFERENCES cms.revisions(entry_id,id) ON DELETE RESTRICT;
ALTER TABLE cms.entries ADD CONSTRAINT published_belongs_to_entry FOREIGN KEY(id,published_revision_id) REFERENCES cms.revisions(entry_id,id) ON DELETE RESTRICT;
CREATE TABLE cms.public_entries (
 entry_id uuid PRIMARY KEY REFERENCES cms.entries(id) ON DELETE RESTRICT, revision_id uuid NOT NULL,
 slug text NOT NULL, locale text NOT NULL, public_payload jsonb NOT NULL, published_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(locale,slug), FOREIGN KEY(entry_id,revision_id) REFERENCES cms.revisions(entry_id,id) ON DELETE RESTRICT
);
CREATE TABLE cms.audit_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 action text NOT NULL CHECK(action IN ('bootstrap','create','edit','restore','publish','unpublish')),
 entry_id uuid REFERENCES cms.entries(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cms.publication_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_id uuid NOT NULL REFERENCES cms.entries(id) ON DELETE RESTRICT,
 revision_id uuid NOT NULL, action text NOT NULL CHECK(action IN ('publish','unpublish')),
 created_at timestamptz NOT NULL DEFAULT now(), status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','done')),
 FOREIGN KEY(entry_id,revision_id) REFERENCES cms.revisions(entry_id,id) ON DELETE RESTRICT
);
REVOKE ALL ON ALL TABLES IN SCHEMA cms FROM PUBLIC;
GRANT USAGE ON SCHEMA cms TO plotflow_cms_staging_app;
GRANT SELECT ON ALL TABLES IN SCHEMA cms TO plotflow_cms_staging_app;
GRANT INSERT ON cms.identities,cms.grants,cms.entries,cms.revisions,cms.public_entries,cms.audit_events,cms.publication_outbox TO plotflow_cms_staging_app;
GRANT UPDATE(draft_revision_id,published_revision_id,lock_version,updated_at) ON cms.entries TO plotflow_cms_staging_app;
GRANT UPDATE(revision_id,public_payload,published_at) ON cms.public_entries TO plotflow_cms_staging_app;
GRANT DELETE ON cms.public_entries TO plotflow_cms_staging_app;
-- No UPDATE or DELETE on revisions, grants or audit; no DDL privileges.
COMMIT;
