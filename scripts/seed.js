const areas = {
  Zirakpur: ['VIP Road', 'Patiala Road', 'Dhakoli'],
  Mohali: ['Sector 82', 'Aerocity', 'Sector 66'],
  Panchkula: ['Sector 20', 'MDC', 'Sector 12'],
  Kharar: ['Landran Road', 'Sunny Enclave', 'Khanpur'],
  Kurali: ['Chandigarh Road', 'Morinda Road', 'Siswan Road'],
  Lalru: ['Ambala Road', 'Lalru Mandi', 'Handesra Road'],
  Derabassi: ['Barwala Road', 'Gulabgarh Road', 'Ambala Highway'],
  Chandigarh: ['Sector 17', 'Sector 35', 'Industrial Area'],
};
const cities = Object.keys(areas),
  types = ['Apartments', 'Shops', 'Plots', 'Industrial'],
  fullTypes = ['Apartments', 'Commercial shops', 'Residential plots', 'Industrial land'];
const names =
  'Aranya Elm Aster Linden Pearl Maple Oak Amara Grove Alba Willow Cedar Riverstone Palma Haven Olive Blossom Saffron Amber Magnolia Solis Atlas Coral Noor'.split(
    ' ',
  );
const db = [];
cities.forEach((city, c) =>
  areas[city].forEach((area, a) =>
    types.forEach((type, t) => {
      const j = c * 3 + a,
        k = (c + a) % 3;
      db.push({
        id: db.length,
        city,
        area,
        t,
        name:
          names[j] +
          ' ' +
          [
            ['Heights', 'Residences', 'Towers'],
            ['Galleria', 'Square', 'Plaza'],
            ['Greens', 'Gardens', 'Enclave'],
            ['Industrial Park', 'Works', 'Estate'],
          ][t][k],
        price: [78, 36, 44, 115][t] + ((j * 7 + t * 4) % 39),
        stage: ['Ready to move', 'Under construction', 'New launch'][(j + t) % 3],
        img: t ? 'p' + t : ['p0', 'home2', 'm2'][a],
      });
    }),
  ),
);
const choices = (p) =>
  p.t === 0
    ? ['2 BHK', '3 BHK', '4 BHK']
    : p.t === 1
      ? ['Ground', 'First floor', 'Second floor']
      : p.t === 2
        ? ['100 sq yd', '150 sq yd', '250 sq yd']
        : ['0.5 acre', '1 acre', '2 acres'];
const unit = (b, u) => ['G', '1', '2'][b] + '-0' + (u + 1);
const rate = (p, b, u) =>
  Math.round(
    p.price *
      [
        [1, 1.29, 1.67][b],
        [1.5, 1.18, 1][b] * [1, 1.34, 1.78, 2.21][u],
        [1, 1.5, 2.5][b],
        [1, 2, 4][b],
      ][p.t],
  );
const amenities = [
  ['Pool', 'Gym', 'Clubhouse', 'Security', 'Play area', 'Power backup'],
  ['Parking', 'Food court', 'Lifts', 'Security', 'High frontage', 'Power backup'],
  ['Gated entry', 'Wide roads', 'Parks', 'Lighting', 'Water supply', 'Security'],
  ['Truck access', 'Loading area', 'Power supply', 'Drainage', 'Water supply', 'Security'],
];
const perks = [
  'Landscaped courtyards, sunlit balconies and covered parking for residents.',
  'Street-facing shops, generous display windows and a shared pedestrian plaza.',
  'Choose your plot size and plan a home around a green central park.',
  'Separate freight access, wide turning lanes and space for future expansion.',
];
import { readUnit, saveProject, saveUnit, project } from '../src/inventory.js';
import { categories } from '../src/shared.js';
export async function seed(pool) {
  await pool.tx(async (tx) => {
    if (await tx.one('SELECT id FROM cities LIMIT 1')) return;
    for (const city of cities) {
      const c = await tx.one('INSERT INTO cities(name) VALUES($1) RETURNING id', [city]);
      for (const area of areas[city]) {
        const a = await tx.one('INSERT INTO areas(city_id,name) VALUES($1,$2) RETURNING id', [
          c.id,
          area,
        ]);
        for (const p of db.filter((row) => row.city === city && row.area === area)) {
          const { t } = p;
          const listing = await saveProject(
            tx,
            project.parse({
              name: p.name,
              category: categories[t],
              area_id: a.id,
              description: fullTypes[t] + ' on ' + area + ', ' + city + '. Illustrative listing.',
              stage: p.stage,
              featured: t === 0,
              published: true,
              start_price: p.price * 100000,
              amenities: amenities[t],
              perks: [perks[t]],
              photos: [...new Set(t ? [p.img] : [p.img, 'home1', 'm0', 'm1', 'm2', 'm3'])].map(
                (f) => '/media/' + f + '.jpg',
              ),
              videos: ['/media/tour' + t + '.mp4'],
            }),
          );
          for (let b = 0; b < 3; b++)
            for (let u = 0; u < (t === 1 ? 4 : 1); u++) {
              await saveUnit(
                tx,
                listing.id,
                readUnit(listing.category, {
                  label: t === 1 ? 'Shop ' + unit(b, u) : choices(p)[b],
                  bhk: t === 0 ? b + 2 : null,
                  floor_no: t === 1 ? b : null,
                  unit_no: t === 1 ? unit(b, u) : null,
                  size_value: [
                    [1240, 1680, 2250][b],
                    [380, 510, 675, 840][u],
                    [100, 150, 250][b],
                    [0.5, 1, 2][b],
                  ][t],
                  size_unit: ['sq ft', 'sq ft', 'sq yd', 'acre'][t],
                  plan_url: '/media/plan-' + t + '-' + b + '-' + u + '.svg',
                  price: rate(p, b, u) * 100000,
                  available: t === 1 ? 1 : 3 + ((p.id + b) % 8),
                }),
              );
            }
        }
      }
    }
  });
}
