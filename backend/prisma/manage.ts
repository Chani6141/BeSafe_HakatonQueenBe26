import 'dotenv/config';
import { sweepWatchlist } from '../src/watchlist';
import { Client } from 'pg';
import { cleanup, seed } from './data';
import { pgOptions } from './connection';

async function main() {
  if (!process.env.DIRECT_URL) throw new Error('Missing DIRECT_URL');
  const db = new Client(pgOptions(process.env.DIRECT_URL));
  await db.connect();
  try {
    await db.query('BEGIN');
    if (process.argv[2] === 'seed') {
      await seed((sql, params) => db.query(sql, params));
    } else if (process.argv[2] === 'cleanup') {
      await sweepWatchlist(async (sql, params) => (await db.query(sql, params)).rows);
      const result = await db.query(cleanup);
      console.log('Expired events removed:', result.rowCount);
    } else throw new Error('Expected seed or cleanup');
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await db.end();
  }
}

main().catch(error => {
  console.error('Database task failed', error.code ?? error.name);
  process.exitCode = 1;
});
