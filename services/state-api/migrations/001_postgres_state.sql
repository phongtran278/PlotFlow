BEGIN;

CREATE SCHEMA IF NOT EXISTS plotflow;

CREATE TABLE IF NOT EXISTS plotflow.project_state (
  project_id text PRIMARY KEY,
  payload text NOT NULL CHECK (octet_length(payload) <= 262144),
  revision uuid NOT NULL DEFAULT gen_random_uuid()
);

INSERT INTO plotflow.project_state (project_id, payload)
VALUES ('plotflow-postgres-smoke', '{"version":1,"projectId":"plotflow-postgres-smoke","storage":{}}')
ON CONFLICT (project_id) DO NOTHING;

GRANT USAGE ON SCHEMA plotflow TO plotflow_staging_app;
GRANT SELECT ON TABLE plotflow.project_state TO plotflow_staging_app;
GRANT UPDATE (payload, revision) ON TABLE plotflow.project_state TO plotflow_staging_app;

COMMIT;
