import { z } from 'zod';
import { allow, reply, id, check } from './shared.js';
import { visible, columns, joins } from './catalog.js';
import { usable } from './auth.js';
export function customer(api, db) {
  const visitor = allow(db, 'guest', 'buyer'),
    buyer = allow(db, 'buyer');
  api.get('/saved', visitor, async (req, res) => {
    reply(
      res,
      await db.all(
        'SELECT ' +
          columns +
          joins +
          ' JOIN favourites f ON f.project_id=p.id WHERE ' +
          visible +
          ' AND person_id=$1 ORDER BY f.created_at DESC',
        [req.user.id],
      ),
    );
  });
  api.put('/saved/:id', visitor, async (req, res) => {
    const key = id.parse(req.params.id);
    check(
      await db.one('SELECT p.id FROM projects p WHERE ' + visible + ' AND p.id=$1', [key]),
      404,
      'NOT_FOUND',
      'Project unavailable',
    );
    await db.query(
      'INSERT INTO favourites(person_id,project_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
      [req.user.id, key],
    );
    reply(res, { project_id: key, saved: true });
  });
  api.delete('/saved/:id', visitor, async (req, res) => {
    const key = id.parse(req.params.id);
    await db.query('DELETE FROM favourites WHERE person_id=$1 AND project_id=$2', [
      req.user.id,
      key,
    ]);
    reply(res, { project_id: key, saved: false });
  });
  api.post('/enquiries', buyer, async (req, res) => {
    const x = z
      .strictObject({ unit_id: id, message: z.string().trim().max(1000).default('Please call me') })
      .parse(req.body);
    await usable(db, x.unit_id);
    const row = await db.one(
      'INSERT INTO enquiries(person_id,unit_id,message) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING *',
      [req.user.id, x.unit_id, x.message],
    );
    check(row, 409, 'ALREADY_REQUESTED', 'You already have an open request for this option.');
    reply(res, row, 'Callback requested', 201);
  });
  api.get('/enquiries', buyer, async (req, res) => {
    reply(
      res,
      await db.all(
        `SELECT e.id,e.status,e.message,e.created_at,e.updated_at,e.unit_id,u.label,p.id AS project_id,p.name AS project,
   u.active AND p.published AS listed FROM enquiries e JOIN units u ON e.unit_id=u.id JOIN projects p ON p.id=u.project_id
   WHERE e.person_id=$1 ORDER BY e.id DESC`,
        [req.user.id],
      ),
    );
  });
}
