-- Staging-only tenant onboarding. Functions are the only runtime write surface.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'plotflow_cms_staging'
    OR current_user <> 'plotflow_cms_staging_migrator'
    OR to_regnamespace('plotflow') IS NOT NULL
    OR to_regclass('cms.mutation_receipts') IS NULL
    OR NOT EXISTS(SELECT 1 FROM cms.configuration_schema_version WHERE version=1) THEN
  RAISE EXCEPTION 'CMS team access migration rejected: wrong database, role or schema';
 END IF;
END $$;

ALTER TABLE cms.teams ADD COLUMN access_version integer NOT NULL DEFAULT 1 CHECK(access_version>0);
ALTER TABLE cms.team_memberships ADD COLUMN display_email text CHECK(length(display_email)<=254);
CREATE TABLE cms.team_invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 team_id uuid NOT NULL REFERENCES cms.teams(id) ON DELETE RESTRICT,
 email text NOT NULL CHECK(length(email) BETWEEN 3 AND 254 AND email=lower(email)),
 token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 team_role text NOT NULL CHECK(team_role IN ('team_admin','member')),
 project_id uuid,
 project_role text CHECK(project_role IN ('project_admin','designer','viewer')),
 created_by uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '72 hours'),
 revoked_at timestamptz,
 accepted_at timestamptz,
 accepted_by uuid REFERENCES cms.identities(id) ON DELETE RESTRICT,
 CHECK((team_role='team_admin' AND project_id IS NULL AND project_role IS NULL)
    OR (team_role='member' AND project_id IS NOT NULL AND project_role IS NOT NULL)),
 CHECK((accepted_at IS NULL)=(accepted_by IS NULL)),
 CHECK(revoked_at IS NULL OR accepted_at IS NULL),
 FOREIGN KEY(team_id,project_id) REFERENCES cms.team_projects(team_id,id) ON DELETE RESTRICT
);
CREATE INDEX team_invitations_pending ON cms.team_invitations(team_id,expires_at) WHERE revoked_at IS NULL AND accepted_at IS NULL;
CREATE TABLE cms.team_access_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 team_id uuid NOT NULL REFERENCES cms.teams(id) ON DELETE RESTRICT,
 actor_id uuid NOT NULL REFERENCES cms.identities(id) ON DELETE RESTRICT,
 member_id uuid REFERENCES cms.identities(id) ON DELETE RESTRICT,
 invitation_id uuid REFERENCES cms.team_invitations(id) ON DELETE RESTRICT,
 project_id uuid,
 action text NOT NULL CHECK(action IN ('invite','cancel_invite','accept','change_team_role','revoke_member','set_project_role','revoke_project_role')),
 previous_role text,
 next_role text,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(team_id,project_id) REFERENCES cms.team_projects(team_id,id) ON DELETE RESTRICT
);
CREATE INDEX team_access_events_recent ON cms.team_access_events(team_id,created_at DESC,id);
ALTER TABLE cms.team_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.team_access_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cms.team_invitations,cms.team_access_events FROM PUBLIC,plotflow_cms_staging_app;
CREATE TABLE cms.team_access_schema_version(version integer PRIMARY KEY CHECK(version=1));
INSERT INTO cms.team_access_schema_version VALUES(1);
REVOKE ALL ON cms.team_access_schema_version FROM PUBLIC;
GRANT SELECT ON cms.team_access_schema_version TO plotflow_cms_staging_app;

-- Role check always occurs inside the transaction. Team lock serializes all
-- access mutations, including acceptance, and the check is repeated after lock.
CREATE FUNCTION cms.team_access_admin(t uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path=pg_catalog,cms AS $$
 SELECT EXISTS(SELECT FROM cms.teams WHERE id=t)
   AND (cms.config_platform_owner() OR COALESCE(cms.config_team_role(t)='team_admin',false))
$$;
CREATE FUNCTION cms.team_access_assert(t uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
 SET search_path=pg_catalog,cms AS $$
 BEGIN
  IF cms.config_team() IS DISTINCT FROM t OR NOT cms.team_access_admin(t) THEN RAISE EXCEPTION 'access_not_found'; END IF;
 END $$;

CREATE FUNCTION cms.team_access_list(t uuid, member uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path=pg_catalog,cms AS $$
 DECLARE result jsonb;
 BEGIN
  PERFORM cms.team_access_assert(t);
  PERFORM 1 FROM cms.teams WHERE id=t FOR SHARE;
  PERFORM cms.team_access_assert(t);
  IF member IS NOT NULL AND NOT EXISTS(SELECT FROM cms.team_memberships m WHERE m.team_id=t AND m.identity_id=member AND m.revoked_at IS NULL) THEN
   RAISE EXCEPTION 'access_not_found';
  END IF;
  SELECT jsonb_build_object(
   'team_id',t,'version',s.access_version,'can_manage_admins',cms.config_platform_owner(),'actor_id',cms.config_actor(),
   'members',COALESCE((SELECT jsonb_agg(to_jsonb(q)) FROM (SELECT identity_id AS id,display_email AS email,role,created_at FROM cms.team_memberships WHERE team_id=t AND revoked_at IS NULL ORDER BY display_email NULLS LAST,identity_id LIMIT 200) q),'[]'::jsonb),
   'invitations',COALESCE((SELECT jsonb_agg(to_jsonb(q)) FROM (SELECT id,email,team_role,project_id,project_role,expires_at,created_at FROM cms.team_invitations WHERE team_id=t AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at>now() ORDER BY created_at DESC,id LIMIT 100) q),'[]'::jsonb),
   'projects',COALESCE((SELECT jsonb_agg(to_jsonb(q)) FROM (SELECT id,name,code FROM cms.team_projects WHERE team_id=t ORDER BY name,id LIMIT 200) q),'[]'::jsonb),
   'grants',COALESCE((SELECT jsonb_agg(to_jsonb(q)) FROM (SELECT g.project_id,g.role FROM cms.team_project_grants g JOIN cms.team_memberships m ON m.team_id=g.team_id AND m.identity_id=g.identity_id WHERE g.team_id=t AND g.identity_id=member AND g.revoked_at IS NULL AND m.revoked_at IS NULL AND m.role='member' ORDER BY g.project_id LIMIT 200) q),'[]'::jsonb),
   'audit',COALESCE((SELECT jsonb_agg(to_jsonb(q)) FROM (SELECT id,actor_id,member_id,invitation_id,project_id,action,previous_role,next_role,created_at FROM cms.team_access_events WHERE team_id=t ORDER BY created_at DESC,id LIMIT 100) q),'[]'::jsonb)
  ) INTO result FROM cms.teams s WHERE s.id=t;
  RETURN result;
 END $$;

-- Only explicit operations; no raw table privileges, no legacy grants.
CREATE FUNCTION cms.team_access_mutate(t uuid, expected integer, op text, p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path=pg_catalog,cms AS $$
 DECLARE v integer; a uuid:=cms.config_actor(); m uuid; i uuid; j uuid; r text; old text; em text; h text; pr uuid; gr text; inv cms.team_invitations%ROWTYPE; owner boolean;
 BEGIN
  PERFORM cms.team_access_assert(t);
  SELECT access_version INTO v FROM cms.teams WHERE id=t FOR UPDATE;
  PERFORM cms.team_access_assert(t);
  owner:=cms.config_platform_owner();
  IF op='invite' THEN
   em:=p->>'email'; h:=p->>'hash'; r:=p->>'teamRole'; pr:=(p->>'projectId')::uuid; gr:=p->>'projectRole';
   IF em IS NULL OR length(em)>254 OR em<>lower(em) OR em !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
      OR h IS NULL OR h !~ '^[a-f0-9]{64}$' OR r IS NULL OR r NOT IN ('team_admin','member')
      OR (r='team_admin' AND (pr IS NOT NULL OR gr IS NOT NULL))
      OR (r='member' AND (pr IS NULL OR gr IS NULL OR gr NOT IN ('project_admin','designer','viewer'))) THEN RAISE EXCEPTION 'invalid_invitation'; END IF;
   IF r='team_admin' AND NOT owner THEN RAISE EXCEPTION 'owner_required'; END IF;
   IF pr IS NOT NULL AND NOT EXISTS(SELECT FROM cms.team_projects WHERE team_id=t AND id=pr) THEN RAISE EXCEPTION 'access_not_found'; END IF;
   -- Retry a lost acknowledgment using the same random token; never return its hash.
   SELECT * INTO inv FROM cms.team_invitations WHERE token_hash=h;
   IF FOUND THEN
    IF inv.team_id<>t OR inv.created_by<>a OR inv.email<>em OR inv.team_role<>r OR inv.project_id IS DISTINCT FROM pr OR inv.project_role IS DISTINCT FROM gr
       OR inv.revoked_at IS NOT NULL OR inv.accepted_at IS NOT NULL OR inv.expires_at<=now() THEN RAISE EXCEPTION 'invitation_conflict'; END IF;
    RETURN jsonb_build_object('id',inv.id,'version',v,'expires_at',inv.expires_at);
   END IF;
   IF v IS DISTINCT FROM expected THEN RAISE EXCEPTION 'access_conflict'; END IF;
   IF EXISTS(SELECT FROM cms.team_memberships WHERE team_id=t AND display_email=em AND revoked_at IS NULL) THEN RAISE EXCEPTION 'member_already_active'; END IF;
   IF EXISTS(SELECT FROM cms.team_invitations WHERE team_id=t AND email=em AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at>now()) THEN RAISE EXCEPTION 'invitation_pending'; END IF;
   IF (SELECT count(*) FROM cms.team_invitations WHERE team_id=t AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at>now())>=100
       OR (SELECT count(*) FROM cms.team_invitations WHERE team_id=t AND created_at>now()-interval '24 hours')>=200 THEN RAISE EXCEPTION 'access_quota'; END IF;
   INSERT INTO cms.team_invitations(team_id,email,token_hash,team_role,project_id,project_role,created_by) VALUES(t,em,h,r,pr,gr,a) RETURNING * INTO inv;
   INSERT INTO cms.team_access_events(team_id,actor_id,invitation_id,project_id,action,next_role) VALUES(t,a,inv.id,pr,'invite',coalesce(gr,r));
   UPDATE cms.teams SET access_version=access_version+1 WHERE id=t RETURNING access_version INTO v;
   RETURN jsonb_build_object('id',inv.id,'version',v,'expires_at',inv.expires_at);
  END IF;
  IF v IS DISTINCT FROM expected THEN RAISE EXCEPTION 'access_conflict'; END IF;
  IF op='cancel_invite' THEN
   i:=(p->>'invitationId')::uuid;
   SELECT * INTO inv FROM cms.team_invitations WHERE team_id=t AND id=i AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now();
   IF NOT FOUND THEN RAISE EXCEPTION 'access_not_found'; END IF;
   IF inv.team_role='team_admin' AND NOT owner THEN RAISE EXCEPTION 'owner_required'; END IF;
   UPDATE cms.team_invitations SET revoked_at=now() WHERE id=i;
   INSERT INTO cms.team_access_events(team_id,actor_id,invitation_id,action,previous_role) VALUES(t,a,i,'cancel_invite',inv.team_role);
  ELSIF op IN ('change_team_role','revoke_member','set_project_role','revoke_project_role') THEN
   m:=(p->>'memberId')::uuid;
   SELECT role,display_email INTO old,em FROM cms.team_memberships WHERE team_id=t AND identity_id=m AND revoked_at IS NULL;
   IF NOT FOUND THEN RAISE EXCEPTION 'access_not_found'; END IF;
   IF m=a THEN RAISE EXCEPTION 'self_access_change'; END IF;
   IF old='team_admin' AND NOT owner THEN RAISE EXCEPTION 'owner_required'; END IF;
   IF op='change_team_role' THEN
    IF NOT owner THEN RAISE EXCEPTION 'owner_required'; END IF;
    r:=p->>'role'; IF r IS NULL OR r NOT IN ('member','team_admin') THEN RAISE EXCEPTION 'invalid_access'; END IF;
    IF r=old THEN RETURN jsonb_build_object('version',v); END IF;
    -- Never revive historical project grants when changing a membership role.
    UPDATE cms.team_project_grants SET revoked_at=now() WHERE team_id=t AND identity_id=m AND revoked_at IS NULL;
    UPDATE cms.team_memberships SET role=r,granted_by=a WHERE team_id=t AND identity_id=m;
    WITH removed AS (UPDATE cms.team_invitations SET revoked_at=now() WHERE team_id=t AND created_by=m AND revoked_at IS NULL AND accepted_at IS NULL RETURNING id,team_role)
    INSERT INTO cms.team_access_events(team_id,actor_id,invitation_id,action,previous_role) SELECT t,a,id,'cancel_invite',team_role FROM removed;
    INSERT INTO cms.team_access_events(team_id,actor_id,member_id,action,previous_role,next_role) VALUES(t,a,m,op,old,r);
   ELSIF op='revoke_member' THEN
    UPDATE cms.team_project_grants SET revoked_at=now() WHERE team_id=t AND identity_id=m AND revoked_at IS NULL;
    UPDATE cms.team_memberships SET revoked_at=now() WHERE team_id=t AND identity_id=m;
    WITH removed AS (UPDATE cms.team_invitations SET revoked_at=now() WHERE team_id=t AND (email=em OR created_by=m) AND revoked_at IS NULL AND accepted_at IS NULL RETURNING id,team_role)
    INSERT INTO cms.team_access_events(team_id,actor_id,invitation_id,action,previous_role) SELECT t,a,id,'cancel_invite',team_role FROM removed;
    INSERT INTO cms.team_access_events(team_id,actor_id,member_id,action,previous_role) VALUES(t,a,m,op,old);
   ELSE
    IF old<>'member' THEN RAISE EXCEPTION 'member_required'; END IF;
    j:=(p->>'projectId')::uuid;
    IF NOT EXISTS(SELECT FROM cms.team_projects WHERE team_id=t AND id=j) THEN RAISE EXCEPTION 'access_not_found'; END IF;
    SELECT role INTO old FROM cms.team_project_grants WHERE team_id=t AND project_id=j AND identity_id=m AND revoked_at IS NULL;
    IF op='set_project_role' THEN
     r:=p->>'role'; IF r IS NULL OR r NOT IN ('project_admin','designer','viewer') THEN RAISE EXCEPTION 'invalid_access'; END IF;
     IF r IS NOT DISTINCT FROM old THEN RETURN jsonb_build_object('version',v); END IF;
     INSERT INTO cms.team_project_grants(team_id,project_id,identity_id,role,granted_by) VALUES(t,j,m,r,a)
       ON CONFLICT(team_id,project_id,identity_id) DO UPDATE SET role=EXCLUDED.role,granted_by=EXCLUDED.granted_by,revoked_at=NULL;
    ELSE
     IF old IS NULL THEN RAISE EXCEPTION 'access_not_found'; END IF;
     UPDATE cms.team_project_grants SET revoked_at=now() WHERE team_id=t AND project_id=j AND identity_id=m;
     r:=NULL;
    END IF;
    INSERT INTO cms.team_access_events(team_id,actor_id,member_id,project_id,action,previous_role,next_role) VALUES(t,a,m,j,op,old,r);
   END IF;
  ELSE RAISE EXCEPTION 'invalid_access';
  END IF;
  UPDATE cms.teams SET access_version=access_version+1 WHERE id=t RETURNING access_version INTO v;
  RETURN jsonb_build_object('version',v);
 END $$;

-- Only trusted verified Access claims reach this function. The token is hashed
-- before SQL. Lock ordering is team -> invitation for every access mutation.
CREATE FUNCTION cms.team_access_accept(h text, iss text, sub text, em text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path=pg_catalog,cms AS $$
 DECLARE inv cms.team_invitations%ROWTYPE; t uuid; a uuid; creator_owner boolean; creator_admin boolean;
 BEGIN
  IF h IS NULL OR h !~ '^[a-f0-9]{64}$' OR iss IS NULL OR sub IS NULL OR em IS NULL OR length(em)>254 THEN RAISE EXCEPTION 'invitation_not_found'; END IF;
  SELECT team_id INTO t FROM cms.team_invitations WHERE token_hash=h AND email=em;
  IF NOT FOUND THEN RAISE EXCEPTION 'invitation_not_found'; END IF;
  PERFORM 1 FROM cms.teams WHERE id=t FOR UPDATE;
  SELECT * INTO inv FROM cms.team_invitations WHERE team_id=t AND token_hash=h AND email=em;
  IF NOT FOUND OR inv.revoked_at IS NOT NULL OR inv.expires_at<=now() THEN RAISE EXCEPTION 'invitation_not_found'; END IF;
  SELECT id INTO a FROM cms.identities WHERE issuer=iss AND subject=sub;
  IF inv.accepted_at IS NOT NULL THEN
   IF a IS NULL OR inv.accepted_by<>a OR NOT EXISTS(SELECT FROM cms.team_memberships WHERE team_id=t AND identity_id=a AND revoked_at IS NULL) THEN
    RAISE EXCEPTION 'invitation_not_found';
   END IF;
   RETURN jsonb_build_object('team_id',t,'accepted',true);
  END IF;
  SELECT EXISTS(SELECT FROM cms.grants WHERE identity_id=inv.created_by AND scope='site' AND permission='owner' AND revoked_at IS NULL),
    EXISTS(SELECT FROM cms.team_memberships WHERE team_id=t AND identity_id=inv.created_by AND role='team_admin' AND revoked_at IS NULL)
    INTO creator_owner,creator_admin;
  IF NOT creator_owner AND (inv.team_role='team_admin' OR NOT creator_admin) THEN RAISE EXCEPTION 'invitation_not_found'; END IF;
  IF a IS NOT NULL AND EXISTS(SELECT FROM cms.team_memberships WHERE team_id=t AND identity_id=a AND revoked_at IS NULL) THEN RAISE EXCEPTION 'member_already_active'; END IF;
  IF EXISTS(SELECT FROM cms.team_memberships WHERE team_id=t AND display_email=em AND revoked_at IS NULL) THEN RAISE EXCEPTION 'member_already_active'; END IF;
  IF (SELECT count(*) FROM cms.team_memberships WHERE team_id=t AND revoked_at IS NULL)>=200 THEN RAISE EXCEPTION 'access_quota'; END IF;
  INSERT INTO cms.identities(issuer,subject) VALUES(iss,sub) ON CONFLICT(issuer,subject) DO NOTHING;
  SELECT id INTO a FROM cms.identities WHERE issuer=iss AND subject=sub;
  -- The membership row and new grant are created atomically; older project
  -- grants remain revoked and cannot reappear on rejoining.
  UPDATE cms.team_project_grants SET revoked_at=now() WHERE team_id=t AND identity_id=a AND revoked_at IS NULL;
  INSERT INTO cms.team_memberships(team_id,identity_id,role,granted_by,display_email) VALUES(t,a,inv.team_role,inv.created_by,em)
   ON CONFLICT(team_id,identity_id) DO UPDATE SET role=EXCLUDED.role,granted_by=EXCLUDED.granted_by,display_email=EXCLUDED.display_email,revoked_at=NULL;
  IF inv.team_role='member' THEN
   INSERT INTO cms.team_project_grants(team_id,project_id,identity_id,role,granted_by) VALUES(t,inv.project_id,a,inv.project_role,inv.created_by)
    ON CONFLICT(team_id,project_id,identity_id) DO UPDATE SET role=EXCLUDED.role,granted_by=EXCLUDED.granted_by,revoked_at=NULL;
  END IF;
  UPDATE cms.team_invitations SET accepted_at=now(),accepted_by=a WHERE id=inv.id;
  UPDATE cms.teams SET access_version=access_version+1 WHERE id=t;
  INSERT INTO cms.team_access_events(team_id,actor_id,member_id,invitation_id,project_id,action,next_role) VALUES(t,a,a,inv.id,inv.project_id,'accept',coalesce(inv.project_role,inv.team_role));
  RETURN jsonb_build_object('team_id',t,'accepted',true);
 END $$;

REVOKE ALL ON FUNCTION cms.team_access_admin(uuid),cms.team_access_assert(uuid),cms.team_access_list(uuid,uuid),cms.team_access_mutate(uuid,integer,text,jsonb),cms.team_access_accept(text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cms.team_access_admin(uuid),cms.team_access_list(uuid,uuid),cms.team_access_mutate(uuid,integer,text,jsonb),cms.team_access_accept(text,text,text,text) TO plotflow_cms_staging_app;
COMMIT;
