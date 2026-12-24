import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
export const digest = (s) => createHash('sha256').update(s).digest('hex');
export async function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  const derived = await promisify(scrypt)(password, salt, 64, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 192 * 1024 * 1024,
  });
  return salt + ':' + derived.toString('hex');
}
export function equal(a, b) {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
export function check(ok, status, key, message) {
  if (!ok) throw Object.assign(new Error(message), { status, key });
}
export function found(row) {
  check(row, 404, 'NOT_FOUND', 'This item is unavailable.');
  return row;
}
export function reply(res, data, message = 'OK', code = 200, meta = {}) {
  return res
    .status(code)
    .json({ status: 1, code, message, data, error: null, meta, request_id: res.locals.id });
}
export function fail(res, code, key, message, fields = {}) {
  return res
    .status(code)
    .json({
      status: 0,
      code,
      message,
      data: null,
      error: { key, fields },
      meta: {},
      request_id: res.locals.id,
    });
}
export const id = z
  .union([z.number(), z.string().regex(/^[0-9]+$/)])
  .pipe(z.coerce.number().int().min(1).max(2147483647));
export const label = z.string().trim().min(1).max(100);
export const phone = z
  .string()
  .trim()
  .regex(/^(?:\+91)?[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number')
  .transform((v) => '+91' + v.slice(-10));
export const paging = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};
export const meta = ({ page, limit }, total) => ({
  page,
  limit,
  total,
  has_more: page * limit < total,
});
export const categories = ['apartment', 'shop', 'plot', 'industrial'];
export const stages = ['Ready to move', 'Under construction', 'New launch'];
export const amounts = [5000000, 7500000, 10000000, 15000000, 20000000, 30000000];
export const schedule = [
  ['Booking', 10],
  ['Agreement', 30],
  ['Possession', 60],
];
export async function session(db, user) {
  const token = randomBytes(32).toString('hex');
  const { expires_at } = await db.one(
    "INSERT INTO sessions VALUES($1,$2,now()+interval '24 hours') RETURNING expires_at",
    [digest(token), user.id],
  );
  return {
    token,
    expires_at,
    user: { id: user.id, role: user.role, name: user.name, city: user.city },
  };
}
export function allow(db, ...roles) {
  return async (req, res, next) => {
    const token = req.get('authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
    req.hash = digest(token || '');
    req.user = await db.one(
      'SELECT p.id,p.role,p.name,p.city FROM people p JOIN sessions s ON s.person_id=p.id WHERE digest=$1 AND expires_at>now()',
      [req.hash],
    );
    check(req.user, 401, 'SESSION_REQUIRED', 'Start a session or sign in again.');
    check(
      roles.includes(req.user.role),
      403,
      'FORBIDDEN',
      'This action requires a different account role.',
    );
    next();
  };
}
