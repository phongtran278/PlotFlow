import { Client } from 'pg';

export const VSP_PROJECT = 'vinhomes-saigon-park';
const VSP_UNIT_KEYS = [
  'plotflow-design-assignments-r1',
  'plotflow-unit-pin-layouts-v1',
  'plotflow-floorplan-overrides-v6',
  'plotflow-lot-overlays-r1-v9',
  'plotflow-manual-floorplans-v1',
  'plotflow-campaign-badges-by-unit-v2',
  'plotflow-quick-text-overrides-v1',
];

const SMOKE_PROJECT = 'plotflow-postgres-smoke';
const STATE_ETAG = /^"pg-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"$/;

async function withPostgres(hyperdrive, callback) {
  const client = new Client({
    connectionString: hyperdrive.connectionString,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
  });
  try {
    await client.connect();
    return await callback(client);
  } finally {
    await client.end();
  }
}

function asETag(revision) {
  return '"pg-' + revision + '"';
}

async function readRow(client, projectId, lock = false) {
  const sql = 'SELECT payload, revision FROM plotflow.project_state WHERE project_id = $1';
  const result = await client.query(lock ? sql + ' FOR UPDATE' : sql, [projectId]);
  const row = result.rows[0];
  if (!row) return { status: 404 };
  return { status: 200, state: JSON.parse(row.payload), etag: asETag(row.revision) };
}

async function writeRow(client, projectId, payload, etag) {
  const match = STATE_ETAG.exec(etag);
  if (!match) return { status: 412 };
  const result = await client.query(
    `UPDATE plotflow.project_state
     SET payload = $2, revision = gen_random_uuid()
     WHERE project_id = $1 AND revision = $3::uuid
     RETURNING revision`,
    [projectId, JSON.stringify(payload), match[1]],
  );
  if (result.rowCount !== 1) return { status: 412 };
  return { status: 200, etag: asETag(result.rows[0].revision) };
}

export function readPostgresState(hyperdrive, projectId) {
  return withPostgres(hyperdrive, client => readRow(client, projectId));
}

export function writePostgresState(hyperdrive, projectId, payload, etag) {
  return withPostgres(hyperdrive, client => writeRow(client, projectId, payload, etag));
}

export function checkPostgresConnection(hyperdrive) {
  return withPostgres(hyperdrive, async client => {
    const result = await client.query('SELECT 1 AS ok');
    return result.rows[0]?.ok === 1;
  });
}

export function checkPostgresState(hyperdrive) {
  return withPostgres(hyperdrive, async client => {
    await client.query('BEGIN');
    try {
      const previous = await readRow(client, SMOKE_PROJECT, true);
      if (previous.status !== 200) throw new Error('Missing PostgreSQL fixture');
      const sample = crypto.randomUUID();
      const payload = { version: 1, projectId: SMOKE_PROJECT, storage: { sample } };
      const saved = await writeRow(client, SMOKE_PROJECT, payload, previous.etag);
      const stale = await writeRow(client, SMOKE_PROJECT, payload, previous.etag);
      const current = await readRow(client, SMOKE_PROJECT);
      if (saved.status !== 200 || saved.etag === previous.etag || stale.status !== 412
          || current.etag !== saved.etag || current.state?.storage?.sample !== sample) {
        throw new Error('PostgreSQL state check failed');
      }
    } finally {
      await client.query('ROLLBACK');
    }
    return { ok: true, read: 200, write: 200, stale: 412, rolledBack: true };
  });
}

// Read both sources in one statement so concurrent saves cannot look like drift.
export async function compareVspUnitState(client) {
  const { rows: [counts] } = await client.query(
    `WITH project AS (
      SELECT payload::jsonb -> 'storage' AS storage
      FROM plotflow.project_state WHERE project_id = $1
    ), expected AS (
      SELECT entry.key AS unit_code, jsonb_object_agg(section.key, entry.value) AS unit_data
      FROM project
      CROSS JOIN unnest($2::text[]) AS section(key)
      CROSS JOIN LATERAL jsonb_each((project.storage ->> section.key)::jsonb) AS entry
      GROUP BY entry.key
    ), stored AS (
      SELECT unit_code, unit_data FROM plotflow.vsp_unit_state WHERE project_id = $1
    )
    SELECT
      EXISTS (SELECT FROM project) AS "projectExists",
      count(expected.unit_code)::int AS "expectedUnits",
      count(stored.unit_code)::int AS "storedUnits",
      count(*) FILTER (WHERE expected.unit_data = stored.unit_data)::int AS "matchingUnits"
    FROM expected FULL JOIN stored USING (unit_code)`,
    [VSP_PROJECT, VSP_UNIT_KEYS],
  );
  const { projectExists, expectedUnits, storedUnits, matchingUnits } = counts;
  return {
    ok: projectExists && expectedUnits === matchingUnits && storedUnits === matchingUnits,
    expectedUnits, storedUnits, matchingUnits,
  };
}

export function checkVspUnitState(hyperdrive) {
  return withPostgres(hyperdrive, compareVspUnitState);
}
