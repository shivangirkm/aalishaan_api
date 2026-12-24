import { z } from 'zod';
import { allow, reply, id, found, check, label, phone, paging, meta } from './shared.js';
import { project, readUnit, saveProject, saveUnit } from './inventory.js';
const social = (domain) =>
  z
    .string()
    .max(500)
    .refine((s) => {
      try {
        const u = new URL(s);
        return (
          u.protocol === 'https:' &&
          [domain, 'www.' + domain, 'm.' + domain].includes(u.hostname) &&
          !u.username &&
          !u.password &&
          !u.port
        );
      } catch {
        return false;
      }
    }, 'Enter a valid HTTPS profile link')
    .nullable();
const settings = z.strictObject({
  brand: label,
  phone: phone.nullable(),
  instagram: social('instagram.com'),
  facebook: social('facebook.com'),
});
export function admin(api, db) {
  api.use('/admin', allow(db, 'admin'));
  api.get('/admin/dashboard', async (req, res) => {
    const data = {};
    for (const table of ['cities', 'areas', 'projects', 'units', 'leads', 'enquiries'])
      data[table] = (await db.one('SELECT count(*)::int AS n FROM ' + table)).n;
    data.open_callbacks = (
      await db.one("SELECT count(*)::int AS n FROM enquiries WHERE status='requested'")
    ).n;
    reply(res, data);
  });
  api.put('/admin/config', async (req, res) => {
    const x = settings.parse(req.body);
    reply(
      res,
      await db.one(
        'UPDATE settings SET brand=$1,phone=$2,instagram=$3,facebook=$4 WHERE id=1 RETURNING *',
        [x.brand, x.phone, x.instagram, x.facebook],
      ),
    );
  });
  for (const table of ['cities', 'areas']) {
    const city = table === 'cities',
      schema = z.strictObject(city ? { name: label } : { name: label, city_id: id });
    api.post('/admin/' + table, async (req, res) => {
      const x = schema.parse(req.body);
      reply(
        res,
        await db.one(
          city
            ? 'INSERT INTO cities(name) VALUES($1) RETURNING *'
            : 'INSERT INTO areas(name,city_id) VALUES($1,$2) RETURNING *',
          city ? [x.name] : [x.name, x.city_id],
        ),
        'Created',
        201,
      );
    });
    api.put('/admin/' + table + '/:id', async (req, res) => {
      const x = schema.parse(req.body),
        key = id.parse(req.params.id);
      reply(
        res,
        found(
          await db.one(
            city
              ? 'UPDATE cities SET name=$1 WHERE id=$2 RETURNING *'
              : 'UPDATE areas SET name=$1,city_id=$3 WHERE id=$2 RETURNING *',
            city ? [x.name, key] : [x.name, key, x.city_id],
          ),
        ),
      );
    });
    api.delete('/admin/' + table + '/:id', async (req, res) =>
      reply(
        res,
        found(
          await db.one('DELETE FROM ' + table + ' WHERE id=$1 RETURNING id', [
            id.parse(req.params.id),
          ]),
        ),
        'Deleted',
      ),
    );
  }
  api.post('/admin/projects', async (req, res) =>
    reply(
      res,
      await saveProject(db, project.parse(req.body)),
      'Project created. Add an active unit for public visibility.',
      201,
    ),
  );
  api.get('/admin/projects/:id', async (req, res) => {
    const key = id.parse(req.params.id);
    const row = found(
      await db.one('SELECT *,start_price::float8 AS start_price FROM projects WHERE id=$1', [key]),
    );
    row.units = await db.all(
      'SELECT *,price::float8 AS price FROM units WHERE project_id=$1 ORDER BY id',
      [key],
    );
    reply(res, row);
  });
  api.put('/admin/projects/:id', async (req, res) => {
    const key = id.parse(req.params.id),
      x = project.parse(req.body);
    const old = found(await db.one('SELECT category FROM projects WHERE id=$1', [key]));
    check(
      old.category === x.category,
      409,
      'CATEGORY_FIXED',
      'Create a new project to change the category.',
    );
    reply(res, found(await saveProject(db, x, key)));
  });
  api.post('/admin/projects/:id/units', async (req, res) => {
    const key = id.parse(req.params.id);
    const p = found(await db.one('SELECT category FROM projects WHERE id=$1', [key]));
    reply(res, await saveUnit(db, key, readUnit(p.category, req.body)), 'Unit created', 201);
  });
  api.put('/admin/units/:id', async (req, res) => {
    const key = id.parse(req.params.id);
    const row = found(
      await db.one(
        'SELECT p.category,u.project_id FROM units u JOIN projects p ON p.id=u.project_id WHERE u.id=$1',
        [key],
      ),
    );
    reply(res, found(await saveUnit(db, row.project_id, readUnit(row.category, req.body), key)));
  });
  for (const table of ['projects', 'units']) {
    const field = table === 'projects' ? 'published' : 'active';
    api.delete('/admin/' + table + '/:id', async (req, res) =>
      reply(
        res,
        found(
          await db.one('UPDATE ' + table + ' SET ' + field + '=false WHERE id=$1 RETURNING id', [
            id.parse(req.params.id),
          ]),
        ),
        'Archived',
      ),
    );
  }
  const lists = {
    projects:
      'SELECT id,name,category,area_id,published,start_price::float8 AS start_price FROM projects',
    users: "SELECT id,name,mobile,city,created_at FROM people WHERE role='buyer'",
    ...Object.fromEntries(
      ['leads', 'enquiries'].map((table) => [
        table,
        'SELECT r.*,p.name AS project,u.label,b.mobile,b.name,b.city FROM ' +
          table +
          ' r JOIN units u ON u.id=r.unit_id JOIN projects p ON p.id=u.project_id JOIN people b ON b.id=r.person_id',
      ]),
    ),
  };
  for (const [table, sql] of Object.entries(lists)) {
    api.get('/admin/' + table, async (req, res) => {
      const f = z.strictObject(paging).parse(req.query);
      const { n } = await db.one('SELECT count(*)::int AS n FROM (' + sql + ') AS results');
      reply(
        res,
        await db.all(sql + ' ORDER BY 1 DESC LIMIT $1 OFFSET $2', [
          f.limit,
          (f.page - 1) * f.limit,
        ]),
        'OK',
        200,
        meta(f, n),
      );
    });
  }
  for (const table of ['leads', 'enquiries']) {
    api.patch('/admin/' + table + '/:id', async (req, res) => {
      const x = z
        .strictObject({
          status: z.enum([table === 'leads' ? 'new' : 'requested', 'contacted', 'closed']),
        })
        .parse(req.body);
      reply(
        res,
        found(
          await db.one(
            'UPDATE ' +
              table +
              ' SET status=$1' +
              (table === 'enquiries' ? ',updated_at=now()' : '') +
              ' WHERE id=$2 RETURNING *',
            [x.status, id.parse(req.params.id)],
          ),
        ),
      );
    });
  }
}
