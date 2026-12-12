import { withPostgres, inTransaction } from './postgres.js';

export const INVENTORY_ROUTE = /^\/v1\/projects\/([a-z0-9]+(?:-[a-z0-9]+)*)\/inventories\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

const SHEET_LINK = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]+\/edit\?gid=\d+$/;
const UNIT_CODE = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const FACTS = ['type', 'landArea', 'constructionArea', 'floors', 'roadWidth', 'houseModel', 'architectureCode'];
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.length <= 500;

export function validateInventory(payload) {
  if (!isRecord(payload) || typeof payload.sheetUrl !== 'string' || !SHEET_LINK.test(payload.sheetUrl)
    || !Array.isArray(payload.rows) || !payload.rows.length) return { error: 'invalid_inventory' };

  const seen = new Set();
  const rows = [];
  for (const row of payload.rows) {
    const { unit, offer } = row || {};
    const unitCode = unit?.unitCode;
    if (typeof unitCode !== 'string' || unitCode.length > 80 || !UNIT_CODE.test(unitCode)
      || !isRecord(offer) || !isText(offer.handover) || !isText(offer.policyReference)
      || !isRecord(offer.prices) || !Object.entries(offer.prices).every(([field, value]) =>
        /^[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(field) && typeof value === 'string' && /^(?:\d{1,24})?$/.test(value))) {
      return { error: 'invalid_inventory' };
    }
    if (seen.has(unitCode)) return { error: 'duplicate_unit_code', unitCode };
    seen.add(unitCode);
    const facts = {};
    for (const field of FACTS) {
      if (unit[field] === undefined || unit[field] === '') continue;
      if (!isText(unit[field])) return { error: 'invalid_inventory' };
      facts[field] = unit[field];
    }
    rows.push({
      unit_code: unitCode,
      facts,
      offer: { handover: offer.handover, policyReference: offer.policyReference, prices: offer.prices },
    });
  }
  return { inventory: { sheetUrl: payload.sheetUrl, rows } };
}

const etag = revision => revision ? `"inventory-${revision}"` : '"inventory-empty"';

export async function readInventory(client, scope) {
  const { rows: [result] } = await client.query(
    `SELECT source.sheet_url, source.revision, coalesce((
       SELECT jsonb_agg(jsonb_build_object('unit', unit.facts || jsonb_build_object('unitCode', unit.unit_code),
                   'offer', offer.offer) ORDER BY offer.position)
       FROM plotflow.inventory_offers AS offer
       JOIN plotflow.inventory_units AS unit USING (project_id, zone_id, unit_code)
       WHERE (offer.project_id, offer.zone_id, offer.inventory_id) =
             (source.project_id, source.zone_id, source.inventory_id)
     ), '[]'::jsonb) AS rows
     FROM plotflow.inventory_sources AS source
     WHERE (source.project_id, source.zone_id, source.inventory_id) = ($1, $2, $3)`,
    scope,
  );
  if (!result) return { status: 404, error: 'inventory_not_found' };
  return { status: 200, etag: etag(result.revision), inventory: { sheetUrl: result.sheet_url, rows: result.rows } };
}

export function replaceInventory(client, scope, inventory, expected) {
  return inTransaction(client, async () => {
    // One transaction lock per project serializes cross-inventory identity checks.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('plotflow_inventory'), hashtext($1))", [scope[0]]);
    const current = await readInventory(client, scope);
    if (current.status !== 200) return current;
    if (current.etag !== expected) return { status: 412, error: 'inventory_changed' };
    const { rows: [collision] } = await client.query(
      `SELECT unit_code FROM plotflow.inventory_units
       WHERE project_id = $1 AND zone_id <> $2 AND unit_code = ANY($3::text[])
       ORDER BY unit_code LIMIT 1`,
      [scope[0], scope[1], inventory.rows.map(row => row.unit_code)],
    );
    if (collision) return { status: 409, error: 'duplicate_unit_code', unitCode: collision.unit_code };

    const rows = JSON.stringify(inventory.rows);
    await client.query(
      `INSERT INTO plotflow.inventory_units AS existing (project_id, zone_id, unit_code, facts)
       SELECT $1, $2, unit_code, facts FROM jsonb_to_recordset($3::jsonb) AS row(unit_code text, facts jsonb)
       ON CONFLICT (project_id, unit_code) DO UPDATE SET facts = existing.facts || EXCLUDED.facts`,
      [scope[0], scope[1], rows],
    );
    await client.query('DELETE FROM plotflow.inventory_offers WHERE (project_id, zone_id, inventory_id) = ($1, $2, $3)', scope);
    await client.query(
      `INSERT INTO plotflow.inventory_offers (project_id, zone_id, inventory_id, unit_code, position, offer)
       SELECT $1, $2, $3, item->>'unit_code', position, item->'offer'
       FROM jsonb_array_elements($4::jsonb) WITH ORDINALITY AS row(item, position)`,
      [...scope, rows],
    );
    await client.query(
      `UPDATE plotflow.inventory_sources SET sheet_url = $4, revision = gen_random_uuid()
       WHERE (project_id, zone_id, inventory_id) = ($1, $2, $3)`,
      [...scope, inventory.sheetUrl],
    );
    return readInventory(client, scope);
  });
}

export function readProjectInventory(hyperdrive, scope) {
  return withPostgres(hyperdrive, client => readInventory(client, scope));
}

export function writeProjectInventory(hyperdrive, scope, inventory, expected) {
  return withPostgres(hyperdrive, client => replaceInventory(client, scope, inventory, expected));
}
