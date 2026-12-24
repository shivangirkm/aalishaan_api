import { randomInt, randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  allow,
  session,
  reply,
  check,
  digest,
  equal,
  passwordHash,
  id,
  phone,
  label,
  found,
} from './shared.js';

export async function verifyService(config, path, body) {
  let res, data;
  try {
    res = await fetch('https://verify.twilio.com/v2/Services/' + config.service + '/' + path, {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + Buffer.from(config.sid + ':' + config.auth).toString('base64'),
      },
      body: new URLSearchParams(body),
      signal: AbortSignal.timeout(9000),
    });
    data = await res.json();
  } catch {
    check(false, 503, 'SMS_UNAVAILABLE', 'SMS verification is unavailable. Please retry later.');
  }
  if (path === 'VerificationCheck' && [400, 404].includes(res.status)) return { status: 'invalid' };
  check(res.ok, 503, 'SMS_UNAVAILABLE', 'SMS verification is unavailable. Please retry later.');
  return data;
}
const request = z.strictObject({
  name: label,
  city: label,
  mobile: phone,
  unit_id: id.optional(),
  consent: z.literal(true),
});
const verify = z.strictObject({ challenge_id: z.uuid(), code: z.string().regex(/^\d{6}$/) });
const login = z.strictObject({ email: z.email().max(254), password: z.string().min(1).max(128) });
export async function usable(db, key) {
  return found(
    await db.one(
      'SELECT u.id FROM units u JOIN projects p ON p.id=u.project_id WHERE u.id=$1 AND u.active AND p.published',
      [key],
    ),
  );
}
export function auth(api, db, config, limited, sms = verifyService) {
  const guest = allow(db, 'guest'),
    signed = allow(db, 'guest', 'admin', 'buyer');
  api.post('/sessions/guest', limited, async (req, res) => {
    const data = await db.tx(async (t) =>
      session(t, await t.one("INSERT INTO people(role) VALUES('guest') RETURNING *")),
    );
    reply(res, data, 'Guest session created', 201);
  });
  api.get('/me', signed, (req, res) => reply(res, req.user));
  api.post('/logout', signed, async (req, res) => {
    await db.query('DELETE FROM sessions WHERE digest=$1', [req.hash]);
    reply(res, null, 'Signed out');
  });
  api.post('/admin/login', limited, async (req, res) => {
    const { email, password } = login.parse(req.body);
    const user = await db.one("SELECT * FROM people WHERE role='admin' AND email=$1", [
      email.toLowerCase(),
    ]);
    const attempt = await passwordHash(password, user?.password_hash.split(':')[0]);
    check(
      user && equal(attempt, user.password_hash),
      401,
      'INVALID_CREDENTIALS',
      'Incorrect email or password.',
    );
    const data = await db.tx(async (t) => {
      check(
        await t.one('SELECT id FROM people WHERE id=$1 AND password_hash=$2 FOR UPDATE', [
          user.id,
          attempt,
        ]),
        401,
        'INVALID_CREDENTIALS',
        'Please sign in again.',
      );
      return session(t, user);
    });
    reply(res, data, 'Administrator signed in');
  });
  api.post('/otp/request', limited, guest, async (req, res) => {
    check(
      config.mode !== 'disabled',
      503,
      'OTP_UNAVAILABLE',
      'Mobile verification is temporarily unavailable. Please try again later.',
    );
    const x = request.parse(req.body);
    if (x.unit_id) await usable(db, x.unit_id);
    // Reserve the send before contacting the provider. Shared by all server instances.
    const slot = await db.one(
      `INSERT INTO sms_limits VALUES($1,now(),now(),1)
   ON CONFLICT(mobile_hash) DO UPDATE SET last_sent=now(),
    sends=CASE WHEN sms_limits.window_start<=now()-interval '1 hour' THEN 1 ELSE sms_limits.sends+1 END,
    window_start=CASE WHEN sms_limits.window_start<=now()-interval '1 hour' THEN now() ELSE sms_limits.window_start END
   WHERE sms_limits.last_sent<=now()-interval '60 seconds'
   AND (sms_limits.sends<5 OR sms_limits.window_start<=now()-interval '1 hour') RETURNING sends`,
      [digest(x.mobile)],
    );
    check(
      slot,
      429,
      'OTP_LIMIT',
      'Wait 60 seconds before resending. Maximum five requests per hour.',
    );
    const key = randomUUID(),
      demo = config.mode === 'demo';
    const code = demo ? String(randomInt(100000, 1000000)) : null;
    const proof = demo
      ? digest(key + code)
      : (await sms(config, 'Verifications', { To: x.mobile, Channel: 'sms' })).sid;
    check(proof, 503, 'SMS_UNAVAILABLE', 'Could not start verification.');
    await db.tx(async (t) => {
      await t.query('DELETE FROM challenges WHERE session_digest=$1', [req.hash]);
      await t.query(
        "INSERT INTO challenges(id,session_digest,mobile,name,city,unit_id,proof,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,now()+interval '5 minutes')",
        [key, req.hash, x.mobile, x.name, x.city, x.unit_id ?? null, proof],
      );
    });
    reply(
      res,
      {
        challenge_id: key,
        expires_in: 300,
        resend_after: 60,
        ...(demo ? { demo_code: code } : {}),
      },
      demo ? 'Local demo. No SMS sent.' : 'Code sent',
      201,
    );
  });
  api.post('/otp/verify', guest, limited, async (req, res) => {
    check(
      config.mode !== 'disabled',
      503,
      'OTP_UNAVAILABLE',
      'Mobile verification is temporarily unavailable. Please try again later.',
    );
    const { challenge_id, code } = verify.parse(req.body);
    // Increment attempts outside the verification transaction, even on failure.
    const args = [challenge_id, req.hash];
    const x = await db.one(
      'UPDATE challenges SET attempts=attempts+1 WHERE id=$1 AND session_digest=$2 AND expires_at>now() AND attempts<5 RETURNING *',
      args,
    );
    check(x, 410, 'OTP_EXPIRED', 'Code expired, used or unavailable. Request a new code.');
    const approved =
      config.mode === 'demo'
        ? equal(digest(challenge_id + code), x.proof)
        : (await sms(config, 'VerificationCheck', { VerificationSid: x.proof, Code: code }))
            .status === 'approved';
    check(approved, 422, 'INVALID_OTP', 'The verification code is incorrect.');
    const data = await db.tx(async (t) => {
      check(
        await t.one(
          'DELETE FROM challenges WHERE id=$1 AND session_digest=$2 AND expires_at>now() RETURNING id',
          args,
        ),
        410,
        'OTP_EXPIRED',
        'Request a new code.',
      );
      if (x.unit_id) await usable(t, x.unit_id);
      const user = await t.one(
        `INSERT INTO people(role,name,city,mobile) VALUES('buyer',$1,$2,$3)
     ON CONFLICT(mobile) DO UPDATE SET name=excluded.name,city=excluded.city RETURNING *`,
        [x.name, x.city, x.mobile],
      );
      await t.query(
        'INSERT INTO favourites(person_id,project_id) SELECT $1,project_id FROM favourites WHERE person_id=$2 ON CONFLICT DO NOTHING',
        [user.id, req.user.id],
      );
      if (x.unit_id)
        await t.query('INSERT INTO leads(person_id,unit_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [
          user.id,
          x.unit_id,
        ]);
      await t.query("DELETE FROM people WHERE id=$1 AND role='guest'", [req.user.id]);
      return { ...(await session(t, user)), unit_id: x.unit_id };
    });
    reply(res, data, 'Phone verified. Replace your guest token.');
  });
}
