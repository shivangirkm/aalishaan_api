import { z } from 'zod';
import { categories, label, stages, id } from './shared.js';
const media = z
  .string()
  .max(1500)
  .refine(
    (s) =>
      (process.env.NODE_ENV !== 'production' &&
        /^\/media\/[a-zA-Z0-9_-]+\.(jpg|png|webp|svg|mp4)$/.test(s)) ||
      (URL.canParse(s) && new URL(s).protocol === 'https:'),
    'Use a public HTTPS URL or a bundled media path',
  );
const price = z.number().int().positive().max(1e12);
export const project = z.strictObject({
  area_id: id,
  name: label,
  category: z.enum(categories),
  stage: z.enum(stages),
  description: z.string().trim().min(1).max(3000),
  featured: z.boolean(),
  published: z.boolean(),
  start_price: price,
  photos: z.array(media).min(1).max(24),
  videos: z.array(media).max(8),
  amenities: z.array(label).max(50),
  perks: z.array(label).max(50),
});
export const unit = z.strictObject({
  label,
  bhk: z.number().int().min(1).max(20).nullable().default(null),
  floor_no: z.number().int().min(-5).max(200).nullable().default(null),
  unit_no: label.nullable().default(null),
  size_value: z.number().positive().max(1e9),
  size_unit: z.enum(['sq ft', 'sq yd', 'acre']),
  plan_url: media,
  price,
  available: z.number().int().min(0).max(100000),
  active: z.boolean().default(true),
});
export function readUnit(category, data) {
  const u = unit.parse(data);
  return unit
    .refine(
      (v) =>
        category === 'shop'
          ? v.floor_no !== null && !!v.unit_no && v.bhk === null
          : v.floor_no === null &&
            v.unit_no === null &&
            (category === 'apartment' ? !!v.bhk : v.bhk === null),
      'Provide bhk for apartments, floor_no and unit_no for shops, and omit those fields for land.',
    )
    .parse(u);
}
export async function saveProject(db, x, key) {
  const args = [
    x.area_id,
    x.name,
    x.category,
    x.stage,
    x.description,
    x.featured,
    x.published,
    x.start_price,
    ...[x.photos, x.videos, x.amenities, x.perks].map((a) => JSON.stringify(a)),
  ];
  const fields =
    'area_id,name,category,stage,description,featured,published,start_price,photos,videos,amenities,perks';
  const values = args.map((_, i) => '$' + (i + 1)).join(',');
  const sql = key
    ? 'UPDATE projects SET (' + fields + ')=(' + values + '),updated_at=now() WHERE id=$13'
    : 'INSERT INTO projects(' + fields + ') VALUES(' + values + ')';
  return db.one(
    sql + ' RETURNING *,start_price::float8 AS start_price',
    key ? [...args, key] : args,
  );
}
export async function saveUnit(db, p, x, key) {
  const args = [
    p,
    x.label,
    x.bhk,
    x.floor_no,
    x.unit_no,
    x.size_value,
    x.size_unit,
    x.plan_url,
    x.price,
    x.available,
    x.active,
  ];
  const fields =
    'project_id,label,bhk,floor_no,unit_no,size_value,size_unit,plan_url,price,available,active';
  const values = args.map((_, i) => '$' + (i + 1)).join(',');
  const sql = key
    ? 'UPDATE units SET (' + fields + ')=(' + values + ') WHERE id=$12'
    : 'INSERT INTO units(' + fields + ') VALUES(' + values + ')';
  return db.one(sql + ' RETURNING *,price::float8 AS price', key ? [...args, key] : args);
}
