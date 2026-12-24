import { z } from 'zod';
import {
  reply,
  found,
  id,
  meta,
  paging,
  amounts,
  categories,
  stages,
  allow,
  schedule,
} from './shared.js';

// Public columns are explicitly selected. Never return private unit prices in search.
export const columns = `p.id,p.name,p.category,p.featured,p.stage,p.start_price::float8 AS start_price,
 p.photos->>0 AS cover,a.id AS area_id,a.name AS area,c.id AS city_id,c.name AS city`;
export const joins =
  ' FROM projects p JOIN areas a ON a.id=p.area_id JOIN cities c ON c.id=a.city_id ';
export const visible =
  'p.published AND EXISTS(SELECT 1 FROM units live WHERE live.project_id=p.id AND live.active)';
export const unitColumns =
  'u.id,u.project_id,u.label,u.floor_no,u.unit_no,u.bhk,u.size_value,u.size_unit,u.plan_url';
const query = z.strictObject({
  ...paging,
  city_id: id.optional(),
  area_id: id.optional(),
  category: z.enum(categories).optional(),
  stage: z.enum(stages).optional(),
  q: z.string().trim().max(100).optional(),
  featured: z.enum(['true', 'false']).optional(),
  bhk: z.coerce.number().int().min(1).max(20).optional(),
  max_price: z.coerce.number().int().positive().max(1e12).optional(),
  sort: z.enum(['featured', 'price_asc', 'price_desc', 'newest']).default('featured'),
});
export function catalog(api, db) {
  api.get('/health', async (req, res) => {
    await db.one('SELECT 1');
    reply(res, { ready: true });
  });
  api.get('/config', async (req, res) =>
    reply(res, {
      ...(await db.one('SELECT * FROM settings')),
      currency: 'INR',
      categories,
      stages,
      budgets: amounts,
      bhk: [2, 3, 4],
      country_code: '+91',
    }),
  );
  api.get('/cities', async (req, res) => {
    const q = z
      .string()
      .max(80)
      .parse(req.query.q ?? '');
    reply(
      res,
      await db.all(
        `SELECT c.id,c.name,count(p.id)::int AS projects FROM cities c LEFT JOIN areas a ON a.city_id=c.id
   LEFT JOIN projects p ON p.area_id=a.id AND ${visible}
   WHERE strpos(replace(lower(c.name),' ',''),replace(lower($1),' ',''))>0 GROUP BY c.id ORDER BY c.id`,
        [q],
      ),
    );
  });
  api.get('/cities/:id/areas', async (req, res) => {
    const city = id.parse(req.params.id);
    found(await db.one('SELECT id FROM cities WHERE id=$1', [city]));
    reply(
      res,
      await db.all(
        `SELECT a.id,a.city_id,a.name,count(p.id)::int AS projects FROM areas a LEFT JOIN projects p ON p.area_id=a.id AND ${visible} WHERE a.city_id=$1 GROUP BY a.id ORDER BY a.id`,
        [city],
      ),
    );
  });
  api.get('/projects', async (req, res) => {
    const f = query.parse(req.query),
      args = [],
      where = [visible];
    function bind(v) {
      args.push(v);
      return '$' + args.length;
    }
    for (const [key, column] of Object.entries({
      city_id: 'c.id',
      area_id: 'a.id',
      category: 'p.category',
      stage: 'p.stage',
      featured: 'p.featured',
    })) {
      if (f[key] !== undefined)
        where.push(column + '=' + bind(key === 'featured' ? f.featured === 'true' : f[key]));
    }
    if (f.q)
      where.push(
        "strpos(lower(concat_ws(' ',p.name,a.name,c.name,p.category)),lower(" + bind(f.q) + '))>0',
      );
    if (f.max_price) where.push('p.start_price<=' + bind(f.max_price));
    if (f.bhk)
      where.push(
        'EXISTS(SELECT 1 FROM units u WHERE u.project_id=p.id AND u.active AND u.bhk=' +
          bind(f.bhk) +
          ')',
      );
    const sort = {
      featured: 'p.featured DESC,p.id',
      price_asc: 'p.start_price,p.id',
      price_desc: 'p.start_price DESC,p.id',
      newest: 'p.id DESC',
    }[f.sort];
    const from = joins + 'WHERE ' + where.join(' AND ');
    const { n } = await db.one('SELECT count(*)::int AS n' + from, args);
    const rows = await db.all(
      'SELECT ' +
        columns +
        from +
        ' ORDER BY ' +
        sort +
        ' LIMIT ' +
        bind(f.limit) +
        ' OFFSET ' +
        bind((f.page - 1) * f.limit),
      args,
    );
    reply(res, rows, 'Projects loaded', 200, meta(f, n));
  });
  api.get('/projects/:id', async (req, res) => {
    const key = id.parse(req.params.id);
    const p = found(
      await db.one(
        'SELECT ' +
          columns +
          ',p.description,p.amenities,p.perks,p.photos,p.videos' +
          joins +
          'WHERE ' +
          visible +
          ' AND p.id=$1',
        [key],
      ),
    );
    p.units = await db.all(
      'SELECT ' +
        unitColumns +
        ' FROM units u WHERE u.active AND u.project_id=$1 ORDER BY u.floor_no,u.id',
      [key],
    );
    reply(res, p);
  });
  api.get('/units/:id/details', allow(db, 'buyer', 'admin'), async (req, res) => {
    const unit = found(
      await db.one(
        `SELECT ${unitColumns},u.price::float8 AS price,u.available,p.name AS project FROM units u JOIN projects p ON p.id=u.project_id WHERE p.published AND u.active AND u.id=$1`,
        [id.parse(req.params.id)],
      ),
    );
    if (req.user.role === 'buyer')
      await db.query('INSERT INTO leads(person_id,unit_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [
        req.user.id,
        unit.id,
      ]);
    let remaining = unit.price;
    unit.payment_schedule = schedule.map(([name, percent], i) => {
      const amount =
        i === schedule.length - 1 ? remaining : Math.round((unit.price * percent) / 100);
      remaining -= amount;
      return { name, percent, amount };
    });
    reply(res, unit);
  });
}
