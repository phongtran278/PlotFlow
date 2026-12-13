BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF current_database() <> 'plotflow_staging_isolated' THEN
    RAISE EXCEPTION 'Inventory staging migration requires plotflow_staging_isolated';
  END IF;
END;
$$;

CREATE SCHEMA IF NOT EXISTS plotflow;

CREATE TABLE plotflow.inventory_projects (
  project_id text PRIMARY KEY CHECK (project_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (btrim(name) <> '')
);
CREATE UNIQUE INDEX inventory_projects_name_ci ON plotflow.inventory_projects (lower(btrim(name)));

CREATE TABLE plotflow.inventory_sources (
  project_id text NOT NULL REFERENCES plotflow.inventory_projects (project_id),
  zone_id text NOT NULL,
  inventory_id text NOT NULL,
  sheet_url text NOT NULL DEFAULT '',
  revision uuid,
  PRIMARY KEY (project_id, zone_id, inventory_id)
);

CREATE TABLE plotflow.inventory_units (
  project_id text NOT NULL REFERENCES plotflow.inventory_projects (project_id),
  unit_code text NOT NULL CHECK (unit_code ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$' AND length(unit_code) <= 80),
  zone_id text NOT NULL,
  facts jsonb NOT NULL,
  PRIMARY KEY (project_id, unit_code),
  UNIQUE (project_id, zone_id, unit_code)
);

CREATE TABLE plotflow.inventory_offers (
  project_id text NOT NULL,
  zone_id text NOT NULL,
  inventory_id text NOT NULL,
  unit_code text NOT NULL,
  position integer NOT NULL,
  offer jsonb NOT NULL,
  PRIMARY KEY (project_id, zone_id, inventory_id, unit_code),
  FOREIGN KEY (project_id, zone_id, inventory_id)
    REFERENCES plotflow.inventory_sources (project_id, zone_id, inventory_id),
  FOREIGN KEY (project_id, zone_id, unit_code)
    REFERENCES plotflow.inventory_units (project_id, zone_id, unit_code)
);

INSERT INTO plotflow.inventory_projects (project_id, name)
VALUES ('vinhomes-saigon-park', 'Vinhomes Saigon Park'),
       ('vinhomes-green-paradise', 'Vinhomes Green Paradise');

INSERT INTO plotflow.inventory_sources (project_id, zone_id, inventory_id)
SELECT 'vinhomes-green-paradise', zone_id, inventory_id
FROM (VALUES ('vinh-ngoc'), ('vinh-tien')) AS zones(zone_id)
CROSS JOIN (VALUES ('private'), ('common'), ('vip')) AS inventories(inventory_id);

GRANT SELECT, UPDATE (sheet_url, revision) ON plotflow.inventory_sources TO plotflow_vsp_isolated_app;
GRANT SELECT, INSERT, UPDATE (facts) ON plotflow.inventory_units TO plotflow_vsp_isolated_app;
GRANT SELECT, INSERT, DELETE ON plotflow.inventory_offers TO plotflow_vsp_isolated_app;

COMMIT;
