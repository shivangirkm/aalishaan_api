import { randomBytes } from 'node:crypto';
import { settings, open, migrate } from '../src/db.js';
import { passwordHash } from '../src/shared.js';
import { seed } from './seed.js';
const cmd = process.argv[2],
  config = settings();
if (cmd === 'setup' && config.live)
  throw Error('Use npm run migrate in production. No demo data is allowed.');
const db = await open(config);
try {
  if (['setup', 'migrate'].includes(cmd)) {
    await migrate(db);
    console.log('Database schema ready.');
  }
  if (cmd === 'setup') await seed(db);
  if (cmd === 'admin') {
    const email = (process.env.ADMIN_EMAIL || 'admin@aalishaan.test').trim().toLowerCase();
    if (config.live && !process.env.ADMIN_EMAIL) throw Error('Set ADMIN_EMAIL');
    const password = randomBytes(18).toString('base64url'),
      hash = await passwordHash(password);
    await db.tx(async (t) => {
      const prev = await t.one('SELECT id FROM people WHERE email=$1', [email]);
      if (prev) {
        if (!process.argv.includes('--reset'))
          throw Error('Admin exists. Use npm run admin -- --reset to rotate.');
        await t.query("UPDATE people SET password_hash=$1 WHERE id=$2 AND role='admin'", [
          hash,
          prev.id,
        ]);
        await t.query('DELETE FROM sessions WHERE person_id=$1', [prev.id]);
      } else
        await t.query(
          "INSERT INTO people(role,name,email,password_hash) VALUES('admin','Administrator',$1,$2)",
          [email, hash],
        );
    });
    console.log('Keep private. Email', email, 'Password', password);
  }
  if (['setup', 'inspect'].includes(cmd)) {
    for (const name of ['cities', 'areas', 'projects', 'units', 'leads', 'enquiries']) {
      console.log(name, (await db.one('SELECT count(*)::int AS n FROM ' + name)).n);
    }
    console.table(
      await db.all(
        'SELECT id,name,category,start_price::float8 AS inr FROM projects ORDER BY id LIMIT 5',
      ),
    );
  }
} finally {
  await db.close();
}
