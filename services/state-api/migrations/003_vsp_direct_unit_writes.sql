BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF current_database() <> 'plotflow_staging_isolated' THEN
    RAISE EXCEPTION 'VSP direct unit writes require plotflow_staging_isolated';
  END IF;
END;
$$;

-- Prepare the staging schema without switching the authority for live writes.
CREATE TABLE IF NOT EXISTS plotflow.vsp_unit_storage_mode (
  singleton boolean PRIMARY KEY CHECK (singleton),
  direct_enabled boolean NOT NULL DEFAULT false
);
INSERT INTO plotflow.vsp_unit_storage_mode (singleton)
VALUES (true) ON CONFLICT (singleton) DO NOTHING;

ALTER TABLE plotflow.vsp_unit_state ADD COLUMN IF NOT EXISTS updated_at timestamptz;

CREATE OR REPLACE FUNCTION plotflow.vsp_composed_state(snapshot jsonb)
RETURNS TABLE (storage jsonb, unit_revisions jsonb, latest_update timestamptz)
LANGUAGE sql STABLE
SET search_path = pg_catalog
AS $$
  WITH fields AS (
    SELECT unnest(ARRAY[
      'plotflow-design-assignments-r1',
      'plotflow-unit-pin-layouts-v1',
      'plotflow-floorplan-overrides-v6',
      'plotflow-lot-overlays-r1-v9',
      'plotflow-manual-floorplans-v1',
      'plotflow-campaign-badges-by-unit-v2',
      'plotflow-quick-text-overrides-v1'
    ]) AS key
  ), units AS MATERIALIZED (
    SELECT unit_code, unit_data, revision, updated_at
    FROM plotflow.vsp_unit_state
    WHERE project_id = 'vinhomes-saigon-park'
  ), maps AS (
    SELECT field.key, jsonb_object_agg(units.unit_code, field.value) AS unit_map
    FROM units CROSS JOIN LATERAL jsonb_each(units.unit_data) AS field
    GROUP BY field.key
  )
  SELECT
    ((snapshot -> 'storage') - ARRAY(SELECT key FROM fields)) ||
      coalesce((SELECT jsonb_object_agg(fields.key, coalesce(maps.unit_map, '{}'::jsonb)::text)
                FROM fields LEFT JOIN maps USING (key)
                WHERE maps.key IS NOT NULL OR (snapshot -> 'storage') ? fields.key), '{}'::jsonb),
    coalesce((SELECT jsonb_object_agg(unit_code, revision) FROM units), '{}'::jsonb),
    (SELECT max(updated_at) FROM units);
$$;

-- Once direct writing is active, a rolled-back Worker must never overwrite
-- canonical unit rows by replaying an older physical project snapshot.
CREATE OR REPLACE FUNCTION plotflow.guard_vsp_snapshot_writer()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF (SELECT direct_enabled FROM plotflow.vsp_unit_storage_mode WHERE singleton)
     AND current_setting('plotflow.vsp_snapshot_writer', true) IS DISTINCT FROM 'composed'
  THEN
    RAISE EXCEPTION 'VSP requires a compatible snapshot writer' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_vsp_snapshot_writer ON plotflow.project_state;
CREATE TRIGGER guard_vsp_snapshot_writer
BEFORE UPDATE OF payload ON plotflow.project_state
FOR EACH ROW WHEN (NEW.project_id = 'vinhomes-saigon-park')
EXECUTE FUNCTION plotflow.guard_vsp_snapshot_writer();

-- A full PUT can reconstruct the same snapshot bytes as before a direct PATCH
-- while intentionally resetting the current unit rows.
DROP TRIGGER IF EXISTS sync_vsp_unit_state ON plotflow.project_state;
CREATE TRIGGER sync_vsp_unit_state
AFTER UPDATE OF payload ON plotflow.project_state
FOR EACH ROW WHEN (NEW.project_id = 'vinhomes-saigon-park')
EXECUTE FUNCTION plotflow.sync_vsp_unit_state_on_save();

-- Switch under the same project lock used by full PUT. The application role
-- can read the switch but only the migration administrator can change it.
CREATE OR REPLACE FUNCTION plotflow.set_vsp_direct_unit_mode(enabled boolean)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  snapshot jsonb;
  restored jsonb;
BEGIN
  SELECT payload::jsonb INTO STRICT snapshot
  FROM plotflow.project_state
  WHERE project_id = 'vinhomes-saigon-park'
  FOR UPDATE;

  IF enabled IS NULL THEN
    RAISE EXCEPTION 'A direct storage mode is required';
  END IF;
  IF (SELECT direct_enabled FROM plotflow.vsp_unit_storage_mode WHERE singleton) = enabled THEN
    RETURN enabled;
  END IF;

  IF enabled THEN
    IF EXISTS (
      WITH expected AS (
        SELECT * FROM plotflow.vsp_unit_entries(snapshot)
      ), stored AS (
        SELECT unit_code, unit_data FROM plotflow.vsp_unit_state
        WHERE project_id = 'vinhomes-saigon-park'
      )
      SELECT 1 FROM expected FULL JOIN stored USING (unit_code)
      WHERE expected.unit_data IS DISTINCT FROM stored.unit_data
    ) THEN
      RAISE EXCEPTION 'VSP tables disagree; resolve drift before switching mode';
    END IF;
  ELSE
    SELECT jsonb_set(snapshot, '{storage}', composed.storage) INTO STRICT restored
    FROM plotflow.vsp_composed_state(snapshot) AS composed;

    PERFORM set_config('plotflow.vsp_snapshot_writer', 'composed', true);
    UPDATE plotflow.project_state
    SET payload = restored::text, revision = gen_random_uuid()
    WHERE project_id = 'vinhomes-saigon-park';
  END IF;

  UPDATE plotflow.vsp_unit_storage_mode SET direct_enabled = enabled WHERE singleton;
  RETURN enabled;
END;
$$;

REVOKE EXECUTE ON FUNCTION plotflow.set_vsp_direct_unit_mode(boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION plotflow.vsp_composed_state(jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION plotflow.guard_vsp_snapshot_writer() FROM PUBLIC;
REVOKE CONNECT ON DATABASE plotflow_staging_isolated FROM PUBLIC, plotflow_staging_app;
GRANT CONNECT ON DATABASE plotflow_staging_isolated TO plotflow_vsp_isolated_app;
GRANT USAGE ON SCHEMA plotflow TO plotflow_vsp_isolated_app;
GRANT SELECT ON plotflow.project_state, plotflow.vsp_unit_state TO plotflow_vsp_isolated_app;
GRANT UPDATE (payload, revision) ON plotflow.project_state TO plotflow_vsp_isolated_app;
GRANT EXECUTE ON FUNCTION plotflow.vsp_composed_state(jsonb) TO plotflow_vsp_isolated_app;
GRANT SELECT ON plotflow.vsp_unit_storage_mode TO plotflow_vsp_isolated_app;
GRANT INSERT, UPDATE, DELETE ON plotflow.vsp_unit_state TO plotflow_vsp_isolated_app;

COMMIT;
