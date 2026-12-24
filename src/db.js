import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
if (existsSync('.env')) process.loadEnvFile('.env');

export function settings(e = process.env) {
  const live = e.NODE_ENV === 'production';
  if (!['development', 'test', 'production'].includes(e.NODE_ENV || 'development'))
    throw Error('Unknown NODE_ENV');
  const config = {
    live,
    url: e.DATABASE_URL,
    mode: e.OTP_MODE || 'demo',
    sid: e.TWILIO_ACCOUNT_SID,
    auth: e.TWILIO_AUTH_TOKEN,
    service: e.TWILIO_VERIFY_SERVICE_SID,
    port: Number(e.PORT || 4100),
    host: live ? '0.0.0.0' : '127.0.0.1',
    ca: e.PG_CA_FILE,
  };
  if (live && (!config.url || !['twilio', 'disabled'].includes(config.mode)))
    throw Error('Production requires DATABASE_URL and OTP_MODE=twilio or disabled');
  if (
    !['demo', 'twilio', 'disabled'].includes(config.mode) ||
    (config.mode === 'twilio' &&
      (!config.auth ||
        !/^AC[0-9a-f]{32}$/i.test(config.sid) ||
        !/^VA[0-9a-f]{32}$/i.test(config.service)))
  )
    throw Error('Invalid OTP configuration');
  if (config.url) {
    const url = new URL(config.url);
    if (!['postgresql:', 'postgres:'].includes(url.protocol) || url.search)
      throw Error(
        'Use a PostgreSQL connection URL without query parameters. TLS is configured separately.',
      );
    if (!live)
      throw Error(
        'Use NODE_ENV=production for external databases. Demo verification is local only.',
      );
  }
  return config;
}
function wrap(connection) {
  const query = (sql, args = []) => connection.query(sql, args);
  const all = async (...a) => (await query(...a)).rows;
  const one = async (...a) => (await all(...a))[0];
  return { query, all, one };
}
export async function open(config, folder = './data') {
  if (!config.url) {
    const db = new PGlite(folder);
    await db.waitReady;
    return {
      ...wrap(db),
      close: () => db.close(),
      tx: (fn) => db.transaction((t) => fn({ ...wrap(t), exec: (s) => t.exec(s) })),
    };
  }
  const pool = new pg.Pool({
    connectionString: config.url,
    ssl: {
      rejectUnauthorized: true,
      ...(config.ca ? { ca: readFileSync(config.ca, 'utf8') } : {}),
    },
    max: 8,
    connectionTimeoutMillis: 6000,
  });
  pool.on('error', () => console.error('Database connection interrupted'));
  return {
    ...wrap(pool),
    close: () => pool.end(),
    tx: async (fn) => {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const result = await fn({ ...wrap(c), exec: (s) => c.query(s) });
        await c.query('COMMIT');
        return result;
      } catch (e) {
        await c.query('ROLLBACK');
        throw e;
      } finally {
        c.release();
      }
    },
  };
}
export async function migrate(db) {
  await db.tx(async (t) => {
    await t.query(
      'CREATE TABLE IF NOT EXISTS migrations(filename text PRIMARY KEY,applied_at timestamptz DEFAULT now())',
    );
    await t.query('LOCK TABLE migrations IN EXCLUSIVE MODE');
    for (const file of readdirSync('migrations')
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      if (await t.one('SELECT filename FROM migrations WHERE filename=$1', [file])) continue;
      await t.exec(readFileSync('migrations/' + file, 'utf8'));
      await t.query('INSERT INTO migrations(filename) VALUES($1)', [file]);
    }
  });
}
