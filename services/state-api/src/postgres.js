import { Client } from 'pg';

export const VSP_PROJECT = 'vinhomes-saigon-park';
export const VSP_UNIT_KEYS = [
  'plotflow-design-assignments-r1',
  'plotflow-unit-pin-layouts-v1',
  'plotflow-floorplan-overrides-v6',
  'plotflow-lot-overlays-r1-v9',
  'plotflow-manual-floorplans-v1',
  'plotflow-campaign-badges-by-unit-v2',
  'plotflow-quick-text-overrides-v1',
];

export const MAX_STATE_BYTES = 256 * 1024;
const SMOKE_PROJECT = 'plotflow-postgres-smoke';
const STATE_ETAG = /^"pg-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"$/;

export async function withPostgres(hyperdrive, callback) {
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

async function usesDirectVspUnits(client) {
  const { rows: [schema] } = await client.query(
    `SELECT current_database() = 'plotflow_staging_isolated'
       AND to_regclass('plotflow.vsp_unit_storage_mode') IS NOT NULL AS ready`,
  );
  if (!schema.ready) return false;
  const { rows: [mode] } = await client.query(
    'SELECT direct_enabled AS enabled FROM plotflow.vsp_unit_storage_mode WHERE singleton',
  );
  return mode?.enabled === true;
}

async function readDirectVspState(client) {
  const { rows: [row] } = await client.query(
    `SELECT p.payload, p.revision, current.storage, current.unit_revisions, current.latest_update
     FROM plotflow.project_state AS p
     CROSS JOIN LATERAL plotflow.vsp_composed_state(p.payload::jsonb) AS current
     WHERE p.project_id = $1`,
    [VSP_PROJECT],
  );
  if (!row) return { status: 404 };
  const state = {
    ...JSON.parse(row.payload),
    storage: row.storage,
    unitRevisions: row.unit_revisions,
  };
  if (row.latest_update && (!state.updatedAt || row.latest_update > new Date(state.updatedAt))) {
    state.updatedAt = row.latest_update.toISOString();
  }
  const version = JSON.stringify([row.revision, Object.entries(row.unit_revisions).sort()]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(version));
  const etag = '"pg-unit-' + Buffer.from(digest).toString('hex') + '"';
  return { status: 200, state, etag, projectRevision: row.revision };
}

async function lockVspSnapshot(client, exclusive) {
  const { rowCount } = await client.query(
    'SELECT project_id FROM plotflow.project_state WHERE project_id = $1 ' +
      (exclusive ? 'FOR UPDATE' : 'FOR KEY SHARE'),
    [VSP_PROJECT],
  );
  return rowCount === 1;
}

async function readRow(client, projectId, lock = false) {
  const revisions = projectId === VSP_PROJECT
    ? `, (SELECT coalesce(jsonb_object_agg(unit_code, revision), '{}'::jsonb)
          FROM plotflow.vsp_unit_state WHERE project_id = $1) AS "unitRevisions"`
    : '';
  const sql = `SELECT payload, revision${revisions} FROM plotflow.project_state WHERE project_id = $1`;
  const result = await client.query(lock ? sql + ' FOR UPDATE' : sql, [projectId]);
  const row = result.rows[0];
  if (!row) return { status: 404 };
  const state = JSON.parse(row.payload);
  if (row.unitRevisions) state.unitRevisions = row.unitRevisions;
  return { status: 200, state, etag: asETag(row.revision) };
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
  return withPostgres(hyperdrive, async client => {
    if (projectId === VSP_PROJECT && await usesDirectVspUnits(client)) return readDirectVspState(client);
    return readRow(client, projectId);
  });
}

export function writePostgresState(hyperdrive, projectId, payload, etag) {
  return withPostgres(hyperdrive, async client => {
    if (projectId !== VSP_PROJECT) return writeRow(client, projectId, payload, etag);
    return inTransaction(client, async () => {
      if (!await lockVspSnapshot(client, true)) return { status: 412 };
      if (await usesDirectVspUnits(client)) {
        const current = await readDirectVspState(client);
        if (current.status !== 200 || current.etag !== etag) return { status: 412 };
        await client.query("SET LOCAL plotflow.vsp_snapshot_writer = 'composed'");
        const result = await writeRow(client, projectId, payload, asETag(current.projectRevision));
        if (result.status !== 200) return result;
        const { state, etag: composedETag } = await readDirectVspState(client);
        return { status: 200, etag: composedETag, unitRevisions: state.unitRevisions };
      }
      const result = await writeRow(client, projectId, payload, etag);
      if (result.status !== 200) return result;
      const { state } = await readRow(client, projectId);
      return { ...result, unitRevisions: state.unitRevisions };
    });
  });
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
  const direct = await usesDirectVspUnits(client);
  const storage = direct
    ? '(SELECT storage FROM plotflow.vsp_composed_state(payload::jsonb))'
    : "payload::jsonb -> 'storage'";
  const { rows: [counts] } = await client.query(
    `WITH project AS (
      SELECT ${storage} AS storage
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
    ...(direct && { storageMode: 'direct' }),
    expectedUnits, storedUnits, matchingUnits,
  };
}

export function checkVspUnitState(hyperdrive) {
  return withPostgres(hyperdrive, compareVspUnitState);
}

export async function inTransaction(client, callback) {
  await client.query('BEGIN');
  try {
    const result = await callback();
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function saveDirectVspUnits(client, changes, updatedAt) {
  // Shared with other unit writers; exclusive only for legacy full snapshots
  // and the administrator's activation/rollback transaction.
  if (!await lockVspSnapshot(client, false)) return { status: 404 };
  if (!await usesDirectVspUnits(client)) return { status: 503 };
  const codes = changes.map(({ code }) => code);
  await client.query(
    `SELECT pg_advisory_xact_lock(hashtext($1), unit.lock_key)
     FROM (SELECT DISTINCT hashtext(code) AS lock_key FROM unnest($2::text[]) AS codes(code)) AS unit
     ORDER BY unit.lock_key`,
    [VSP_PROJECT, codes],
  );
  const { rows } = await client.query(
    'SELECT unit_code, revision FROM plotflow.vsp_unit_state WHERE project_id = $1 AND unit_code = ANY($2)',
    [VSP_PROJECT, codes],
  );
  const revisions = new Map(rows.map(row => [row.unit_code, row.revision]));
  const conflicts = changes.filter(({ code, revision }) => (revisions.get(code) ?? null) !== revision);
  if (conflicts.length) return { status: 412, conflicts: conflicts.map(({ code }) => code) };

  await client.query(
    `WITH changes AS MATERIALIZED (
       SELECT code, data FROM jsonb_to_recordset($2::jsonb) AS entry(code text, data jsonb)
     ), removed AS (
       DELETE FROM plotflow.vsp_unit_state AS saved USING changes
       WHERE saved.project_id = $1 AND saved.unit_code = changes.code AND changes.data = '{}'::jsonb
     )
     INSERT INTO plotflow.vsp_unit_state AS saved (project_id, unit_code, unit_data, updated_at)
     SELECT $1, code, data, $3::timestamptz FROM changes WHERE data <> '{}'::jsonb
     ON CONFLICT (project_id, unit_code) DO UPDATE
     SET unit_data = EXCLUDED.unit_data, revision = gen_random_uuid(), updated_at = EXCLUDED.updated_at
     WHERE saved.unit_data IS DISTINCT FROM EXCLUDED.unit_data`,
    [VSP_PROJECT, JSON.stringify(changes), updatedAt],
  );
  return readDirectVspState(client);
}

async function saveVspUnitsInTransaction(client, changes, updatedAt) {
  if (await usesDirectVspUnits(client)) return saveDirectVspUnits(client, changes, updatedAt);
  // Serialize with existing snapshot writers, then read the revisions in a
  // fresh statement after the lock is acquired.
  await client.query('SELECT project_id FROM plotflow.project_state WHERE project_id = $1 FOR UPDATE', [VSP_PROJECT]);
  const current = await readRow(client, VSP_PROJECT);
  if (current.status !== 200) return current;
  const { unitRevisions, ...state } = current.state;
  const conflicts = changes.filter(({ code, revision }) => (unitRevisions[code] ?? null) !== revision);
  if (conflicts.length) return { status: 412, conflicts: conflicts.map(({ code }) => code) };

  for (const key of VSP_UNIT_KEYS) {
    const raw = state.storage[key];
    const units = raw === undefined ? {} : JSON.parse(raw);
    let changed = false;
    for (const { code, data } of changes) {
      if (Object.hasOwn(data, key)) {
        units[code] = data[key];
        changed = true;
      } else if (Object.hasOwn(units, code)) {
        delete units[code];
        changed = true;
      }
    }
    if (changed) state.storage[key] = JSON.stringify(units);
  }
  state.updatedAt = updatedAt;
  if (new TextEncoder().encode(JSON.stringify(state)).byteLength > MAX_STATE_BYTES) return { status: 413 };
  // Migration 002 applies these changes to the affected unit rows in the
  // same transaction, preserving the snapshot contract for older clients.
  const saved = await writeRow(client, VSP_PROJECT, state, current.etag);
  if (saved.status !== 200) throw new Error('VSP project revision changed while locked');
  return readRow(client, VSP_PROJECT);
}

export function applyVspUnitChanges(client, changes, updatedAt) {
  return inTransaction(client, () => saveVspUnitsInTransaction(client, changes, updatedAt));
}

export function writeVspUnits(hyperdrive, changes, updatedAt) {
  return withPostgres(hyperdrive, client => applyVspUnitChanges(client, changes, updatedAt));
}

export function checkVspUnitWrites(hyperdrive) {
  return withPostgres(hyperdrive, async client => {
    const code = () => 'QA-' + crypto.randomUUID().toUpperCase();
    const first = code();
    const second = code();
    const updatedAt = new Date().toISOString();
    const key = VSP_UNIT_KEYS[0];
    const draft = (unitCode, marker) => ({ code: unitCode, revision: null, data: { [key]: { marker } } });
    await client.query('BEGIN');
    try {
      const a = await saveVspUnitsInTransaction(client, [draft(first, 'first')], updatedAt);
      const b = await saveVspUnitsInTransaction(client, [draft(second, 'second')], updatedAt);
      const stale = await saveVspUnitsInTransaction(client, [draft(first, 'stale')], updatedAt);
      const units = JSON.parse(b.state.storage[key]);
      if (a.status !== 200 || b.status !== 200 || stale.status !== 412 || stale.conflicts[0] !== first
        || units[first]?.marker !== 'first' || units[second]?.marker !== 'second'
        || b.state.unitRevisions[first] !== a.state.unitRevisions[first]) {
        throw new Error('VSP unit write check failed');
      }
    } finally {
      await client.query('ROLLBACK');
    }
    return { differentUnits: [200, 200], sameUnitStale: 412, rolledBack: true };
  });
}
