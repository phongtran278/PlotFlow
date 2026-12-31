BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE plotflow.project_state IN SHARE ROW EXCLUSIVE MODE;

-- Keep the existing state endpoint compatible during the VSP migration.
-- This table tracks unit data separately while project_state remains authoritative.
CREATE TABLE IF NOT EXISTS plotflow.vsp_unit_state (
  project_id text NOT NULL REFERENCES plotflow.project_state (project_id) ON DELETE CASCADE,
  unit_code text NOT NULL CHECK (unit_code ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
  unit_data jsonb NOT NULL CHECK (jsonb_typeof(unit_data) = 'object' AND unit_data <> '{}'::jsonb),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  PRIMARY KEY (project_id, unit_code),
  CHECK (project_id = 'vinhomes-saigon-park')
);

CREATE OR REPLACE FUNCTION plotflow.vsp_unit_entries(snapshot jsonb)
RETURNS TABLE (unit_code text, unit_data jsonb)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $$
DECLARE
  fields constant text[] := ARRAY[
    'plotflow-design-assignments-r1',
    'plotflow-unit-pin-layouts-v1',
    'plotflow-floorplan-overrides-v6',
    'plotflow-lot-overlays-r1-v9',
    'plotflow-manual-floorplans-v1',
    'plotflow-campaign-badges-by-unit-v2',
    'plotflow-quick-text-overrides-v1'
  ];
  field text;
  unit_map jsonb;
  maps jsonb := '{}'::jsonb;
BEGIN
  IF snapshot ->> 'projectId' IS DISTINCT FROM 'vinhomes-saigon-park'
    OR jsonb_typeof(snapshot -> 'storage') IS DISTINCT FROM 'object'
  THEN
    RAISE EXCEPTION 'Invalid Vinhomes Saigon Park snapshot' USING ERRCODE = '22023';
  END IF;

  FOREACH field IN ARRAY fields LOOP
    IF (snapshot -> 'storage') ? field THEN
      unit_map := (snapshot -> 'storage' ->> field)::jsonb;
      IF jsonb_typeof(unit_map) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Invalid unit map in %', field USING ERRCODE = '22023';
      END IF;
      IF EXISTS (
        SELECT 1 FROM jsonb_each(unit_map) AS entry
        WHERE entry.key !~ '^[A-Z0-9]+(-[A-Z0-9]+)*$' OR jsonb_typeof(entry.value) <> 'object'
      ) THEN
        RAISE EXCEPTION 'Invalid unit entry in %', field USING ERRCODE = '22023';
      END IF;
      maps := maps || jsonb_build_object(field, unit_map);
    END IF;
  END LOOP;

  RETURN QUERY
  SELECT entry.key, jsonb_object_agg(section.key, entry.value)
  FROM jsonb_each(maps) AS section
  CROSS JOIN LATERAL jsonb_each(section.value) AS entry
  GROUP BY entry.key;
END;
$$;

CREATE OR REPLACE FUNCTION plotflow.sync_vsp_unit_state(snapshot jsonb)
RETURNS void
LANGUAGE sql
SET search_path = pg_catalog
AS $$
  WITH projected AS MATERIALIZED (
    SELECT * FROM plotflow.vsp_unit_entries(snapshot)
  ), removed AS (
    DELETE FROM plotflow.vsp_unit_state AS saved
    WHERE saved.project_id = 'vinhomes-saigon-park'
      AND NOT EXISTS (SELECT 1 FROM projected WHERE projected.unit_code = saved.unit_code)
  )
  INSERT INTO plotflow.vsp_unit_state AS saved (project_id, unit_code, unit_data)
  SELECT 'vinhomes-saigon-park', projected.unit_code, projected.unit_data
  FROM projected
  LEFT JOIN plotflow.vsp_unit_state AS current
    ON current.project_id = 'vinhomes-saigon-park' AND current.unit_code = projected.unit_code
  WHERE current.unit_data IS DISTINCT FROM projected.unit_data
  ON CONFLICT (project_id, unit_code) DO UPDATE
  SET unit_data = EXCLUDED.unit_data, revision = gen_random_uuid()
  WHERE saved.unit_data IS DISTINCT FROM EXCLUDED.unit_data;
$$;

CREATE OR REPLACE FUNCTION plotflow.sync_vsp_unit_state_on_save()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  PERFORM plotflow.sync_vsp_unit_state(NEW.payload::jsonb);
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION plotflow.vsp_unit_entries(jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION plotflow.sync_vsp_unit_state(jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION plotflow.sync_vsp_unit_state_on_save() FROM PUBLIC;
GRANT SELECT ON plotflow.vsp_unit_state TO plotflow_staging_app;

DO $$
DECLARE
  snapshot jsonb;
BEGIN
  SELECT payload::jsonb INTO STRICT snapshot
  FROM plotflow.project_state
  WHERE project_id = 'vinhomes-saigon-park'
  FOR UPDATE;

  PERFORM plotflow.sync_vsp_unit_state(snapshot);

  IF EXISTS (
    SELECT unit_code, unit_data FROM plotflow.vsp_unit_entries(snapshot)
    EXCEPT
    SELECT unit_code, unit_data FROM plotflow.vsp_unit_state
    WHERE project_id = 'vinhomes-saigon-park'
  ) THEN
    RAISE EXCEPTION 'Vinhomes Saigon Park unit backfill is incomplete';
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS sync_vsp_unit_state ON plotflow.project_state;
CREATE TRIGGER sync_vsp_unit_state
AFTER UPDATE OF payload ON plotflow.project_state
FOR EACH ROW
WHEN (NEW.project_id = 'vinhomes-saigon-park' AND OLD.payload IS DISTINCT FROM NEW.payload)
EXECUTE FUNCTION plotflow.sync_vsp_unit_state_on_save();

COMMIT;
