import assert from 'node:assert/strict';
import test from 'node:test';
import { open, settings, migrate } from '../src/db.js';
import { createApp } from '../src/app.js';
import { seed } from '../scripts/seed.js';
import { passwordHash } from '../src/shared.js';

test('Production refuses simulator or missing secrets', () => {
  assert.throws(() => settings({ NODE_ENV: 'production' }));
  assert.throws(() =>
    settings({ NODE_ENV: 'production', DATABASE_URL: 'postgres://db', OTP_MODE: 'demo' }),
  );
  assert.throws(() => settings({ NODE_ENV: 'development', DATABASE_URL: 'postgres://db' }));
});
test('Complete mobile workflow', async (t) => {
  const config = settings({ NODE_ENV: 'test' }),
    db = await open(config, 'memory://');
  await migrate(db);
  await migrate(db);
  await seed(db);
  await seed(db);
  const credentials = { email: 'admin@sample.test', password: 'local-test-password' };
  await db.query("INSERT INTO people(role,email,password_hash) VALUES('admin',$1,$2)", [
    credentials.email,
    await passwordHash(credentials.password),
  ]);
  const server = createApp(db, config).listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    await db.close();
  });
  await new Promise((done) => server.once('listening', done));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function call(path, method = 'GET', body, token, status = 200) {
    const r = await fetch(base + '/api/v1' + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const x = await r.json();
    assert.equal(r.status, status, method + ' ' + path + ' ' + x.message);
    assert.equal(x.code, status);
    assert.equal(x.status, Number(status < 400));
    assert.ok(x.request_id);
    if (status >= 400) {
      assert.equal(x.data, null);
      assert.ok(x.error.key);
    }
    return x.data;
  }
  const read = (path, token, status) => call(path, 'GET', undefined, token, status);
  const guest = async () => (await call('/sessions/guest', 'POST', {}, null, 201)).token;
  let g, b, a, other, enquiry;
  const lead = { unit_id: 1, name: 'Example', city: 'Mohali', mobile: '9000000000', consent: true };
  async function otp(g, lead) {
    const { challenge_id, demo_code } = await call('/otp/request', 'POST', lead, g, 201);
    return { challenge_id, code: demo_code };
  }
  await t.test('Catalog, pricing boundary, all 504 plans and playable media', async () => {
    assert.equal((await read('/cities')).length, 8);
    assert.equal((await read('/cities?q=dera%20bassi'))[0].name, 'Derabassi');
    assert.equal((await read('/cities/1/areas')).length, 3);
    assert.equal(
      (
        await read(
          '/projects?city_id=1&area_id=1&bhk=3&category=apartment&sort=price_asc&max_price=8000000',
        )
      ).length,
      1,
    );
    assert.equal((await read('/projects?city_id=1&featured=true')).length, 3);
    assert.equal((await read('/projects?q=aranya')).length, 4);
    assert.equal((await read('/projects?limit=50&page=2')).length, 46);
    await read('/projects?page=0', null, 422);
    for (const key of [1, 2, 3, 4]) {
      const x = await read('/projects/' + key);
      assert.equal(x.units.length, key === 2 ? 12 : 3);
      assert.ok(x.units.every((u) => !('price' in u) && !('available' in u)));
      for (const path of [...x.photos, ...x.videos, ...x.units.map((u) => u.plan_url)]) {
        const response = await fetch(base + path, { headers: { Range: 'bytes=0-50' } });
        assert.equal(response.status, 206);
        await response.arrayBuffer();
      }
    }
    assert.equal((await db.one('SELECT count(*)::int AS n FROM units')).n, 504);
    await read('/units/1/details', null, 401);
    await read('/projects/9999', null, 404);
  });
  await t.test('Validation and guest favourites', async () => {
    g = await guest();
    await call('/otp/request', 'POST', '{', g, 400);
    await call('/otp/request', 'POST', { ...lead, mobile: '123' }, g, 422);
    await call('/otp/request', 'POST', { ...lead, consent: false }, g, 422);
    await read('/units/1/details', g, 403);
    await call('/saved/1', 'PUT', {}, g);
    await call('/saved/1', 'PUT', {}, g);
    assert.equal((await read('/saved', g)).length, 1);
  });
  await t.test('Session binding, resend, wrong OTP, replay and guest transfer', async () => {
    const body = await otp(g, lead);
    await call('/otp/request', 'POST', lead, g, 429);
    await call('/otp/verify', 'POST', body, await guest(), 410);
    await call('/otp/verify', 'POST', { ...body, code: '000000' }, g, 422);
    b = (await call('/otp/verify', 'POST', body, g)).token;
    await call('/otp/verify', 'POST', body, g, 401);
    assert.equal((await read('/saved', b)).length, 1);
    await call('/saved/1', 'DELETE', undefined, b);
    const unit = await read('/units/1/details', b);
    assert.equal(
      unit.payment_schedule.reduce((s, x) => s + x.amount, 0),
      unit.price,
    );
    await read('/admin/users', b, 403);
  });
  await t.test('Private callbacks and duplicate protection', async () => {
    enquiry = await call('/enquiries', 'POST', { unit_id: 1 }, b, 201);
    await call('/enquiries', 'POST', { unit_id: 1 }, b, 409);
    const g2 = await guest();
    other = (
      await call('/otp/verify', 'POST', await otp(g2, { ...lead, mobile: '9000000001' }), g2)
    ).token;
    assert.deepEqual(await read('/enquiries', other), []);
    await call('/admin/enquiries/' + enquiry.id, 'PATCH', { status: 'closed' }, other, 403);
  });
  await t.test('Admin account, settings, CRM and inventory updates', async () => {
    a = (await call('/admin/login', 'POST', credentials)).token;
    assert.equal((await read('/admin/dashboard', a)).projects, 96);
    for (const key of ['projects', 'users', 'leads', 'enquiries'])
      assert.ok((await read('/admin/' + key, a)).length);
    await call('/admin/enquiries/' + enquiry.id, 'PATCH', { status: 'contacted' }, a);
    assert.equal((await read('/enquiries', b))[0].status, 'contacted');
    await call('/admin/leads/1', 'PATCH', { status: 'closed' }, a);
    const config = { brand: 'Example', phone: null, instagram: null, facebook: null };
    await call('/admin/config', 'PUT', { ...config, instagram: 'https://invalid.example' }, a, 422);
    await call('/admin/config', 'PUT', config, a);
    assert.equal((await read('/config')).brand, 'Example');
    const c = await call('/admin/cities', 'POST', { name: 'Sample' }, a, 201);
    const area = await call('/admin/areas', 'POST', { name: 'Block 1', city_id: c.id }, a, 201);
    const { id: old, updated_at, units, ...copy } = await read('/admin/projects/1', a);
    const p = await call('/admin/projects', 'POST', { ...copy, area_id: area.id }, a, 201);
    await read('/projects/' + p.id, null, 404);
    const { id: k, project_id, ...u } = units[0];
    const unit = await call('/admin/projects/' + p.id + '/units', 'POST', u, a, 201);
    await call('/admin/units/' + unit.id, 'PUT', { ...u, price: 9000000 }, a);
    assert.equal((await read('/units/' + unit.id + '/details', b)).price, 9000000);
    await call('/admin/projects/' + p.id, 'PUT', { ...copy, name: 'Updated' }, a);
    assert.equal((await read('/projects/' + p.id)).name, 'Updated');
    await call('/admin/units/' + unit.id, 'DELETE', undefined, a);
    await call('/admin/projects/' + p.id, 'DELETE', undefined, a);
    await read('/projects/' + p.id, null, 404);
    await call('/logout', 'POST', {}, a);
    await read('/admin/dashboard', a, 401);
  });
  await t.test('Returning buyer and simulated SMS adapter', async () => {
    const challengeUser = await guest();
    const login = await otp(challengeUser, { ...lead, mobile: '9000000019', unit_id: undefined });
    const verified = await call('/otp/verify', 'POST', login, challengeUser);
    assert.equal(verified.unit_id, null);
    const provider = async (_, path, params) => {
      if (path === 'Verifications') {
        assert.equal(params.To, '+919000000018');
        return { sid: 'VE-example' };
      }
      assert.equal(params.VerificationSid, 'VE-example');
      return { status: params.Code === '123456' ? 'approved' : 'pending' };
    };
    const live = createApp(db, { mode: 'twilio', live: true }, provider).listen(0, '127.0.0.1');
    await new Promise((ok) => live.once('listening', ok));
    try {
      const host = 'http://127.0.0.1:' + live.address().port;
      assert.equal((await fetch(host + '/lab/')).status, 404);
      const user = await guest();
      const post = async (path, body) =>
        (
          await fetch(host + '/api/v1/otp/' + path, {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + user, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        ).json();
      const result = await post('request', { ...lead, mobile: '9000000018' });
      assert.ok(result.data.challenge_id);
      assert.ok(!('demo_code' in result.data));
      const proof = { challenge_id: result.data.challenge_id, code: '123456' };
      assert.equal((await post('verify', { ...proof, code: '000000' })).code, 422);
      assert.equal((await post('verify', proof)).data.user.role, 'buyer');
    } finally {
      live.close();
    }
  });
  await t.test('Code attempt cap, expiry, bad route and safe error', async () => {
    const user = await guest(),
      body = await otp(user, { ...lead, mobile: '9000000002' });
    for (let i = 0; i < 5; i++)
      await call('/otp/verify', 'POST', { ...body, code: '000000' }, user, 422);
    await call('/otp/verify', 'POST', body, user, 410);
    await db.query("UPDATE sessions SET expires_at=now()-interval '1 minute'");
    await read('/me', b, 401);
    await read('/typo', null, 404);
    await db.query('DROP TABLE settings');
    await read('/config', null, 500);
  });
});
