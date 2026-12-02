import { Client } from 'pg';

export async function checkPostgresConnection(hyperdrive) {
  const client = new Client({
    connectionString: hyperdrive.connectionString,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
  });
  try {
    await client.connect();
    const result = await client.query('SELECT 1 AS ok');
    return result.rows[0]?.ok === 1;
  } finally {
    await client.end();
  }
}
