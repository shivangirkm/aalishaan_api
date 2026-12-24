// Each example is shared by the Postman collection and local practice page.
import { writeFileSync } from 'node:fs';
const examples = [];
let section = '';
function add(name, method, path, auth = '', body = null, save = '', status = 200, tip = '') {
  examples.push({ section, name, method, path, auth, body, save, status, tip });
}
section = '1  •  Explore';
add(
  'Health check',
  'GET',
  'health',
  '',
  '',
  '',
  200,
  'Start here. A ready value of true means the database responded.',
);
add('Brand, contact & filters', 'GET', 'config');
add(
  'Find cities',
  'GET',
  'cities?q=zir',
  '',
  '',
  '',
  200,
  'Change zir to Mohali, or leave q empty to load all cities.',
);
add('Areas in Zirakpur', 'GET', 'cities/1/areas');
add('Featured projects', 'GET', 'projects?city_id=1&featured=true');
add(
  'Search & filter',
  'GET',
  'projects?city_id=1&area_id=1&category=apartment&bhk=3&max_price=10000000&sort=price_asc&page=1&limit=10',
  '',
  '',
  '',
  200,
  'Prices are rupees. Filters apply to the public starting price.',
);
add(
  'Project and layouts',
  'GET',
  'projects/1',
  '',
  '',
  '',
  200,
  'Unit labels, photos, videos and plans are public. Exact prices and stock are private.',
);
add('Shop floors and units', 'GET', 'projects/2');
add('Plot sizes', 'GET', 'projects/3');
add('Industrial land', 'GET', 'projects/4');
section = '2  •  Buyer journey';
add(
  'Start as guest',
  'POST',
  'sessions/guest',
  '',
  {},
  'guest',
  201,
  'The guest token is kept in this page for the next requests.',
);
add('Save a home', 'PUT', 'saved/1', 'guest', {});
add('Guest favourites', 'GET', 'saved', 'guest');
add(
  'Request OTP',
  'POST',
  'otp/request',
  'guest',
  { name: 'Demo Buyer', city: 'Mohali', mobile: '9000000000', consent: true, unit_id: 1 },
  'challenge',
  201,
  'Fictional data only. Wait 60 seconds before resending. For sign-in without a project omit unit_id.',
);
add(
  'Verify OTP',
  'POST',
  'otp/verify',
  'guest',
  { challenge_id: '{{challenge}}', code: '{{code}}' },
  'buyer',
  200,
  'The demo code and challenge are filled automatically. Verification replaces the guest token.',
);
add('My profile', 'GET', 'me', 'buyer');
add('Unlock price & stock', 'GET', 'units/1/details', 'buyer');
add('Saved after verification', 'GET', 'saved', 'buyer');
add('Remove favourite', 'DELETE', 'saved/1', 'buyer');
add(
  'Request callback',
  'POST',
  'enquiries',
  'buyer',
  { unit_id: 1, message: 'Can I visit on Saturday?' },
  'enquiry',
  201,
  'An existing open callback returns 409. Use My enquiries to find it.',
);
add('My enquiries', 'GET', 'enquiries', 'buyer');
section = '3  •  Learn from errors';
add(
  'Missing session',
  'GET',
  'units/1/details',
  '',
  null,
  '',
  401,
  'Expected 401. Try the verified request in Buyer journey.',
);
add(
  'Invalid page number',
  'GET',
  'projects?page=0',
  '',
  null,
  '',
  422,
  'Read error.fields.page and change 0 to 1.',
);
add(
  'Buyer cannot edit',
  'GET',
  'admin/users',
  'buyer',
  null,
  '',
  403,
  'A buyer token cannot read other users.',
);
add('Unknown property', 'GET', 'projects/999999', '', null, '', 404);
section = '4  •  Admin';
add(
  'Admin sign-in',
  'POST',
  'admin/login',
  '',
  { email: 'admin@aalishaan.test', password: '{{password}}' },
  'admin',
  200,
  'Use the private password from npm run admin. The app must never ship with this password.',
);
for (const k of ['dashboard', 'projects', 'leads', 'enquiries', 'users'])
  add('View ' + k, 'GET', 'admin/' + k, 'admin');
add('Load a project for editing', 'GET', 'admin/projects/1', 'admin');
add('Update callback status', 'PATCH', 'admin/enquiries/{{enquiry}}', 'admin', {
  status: 'closed',
});
add('Update lead status', 'PATCH', 'admin/leads/1', 'admin', { status: 'contacted' });
add(
  'Update business contacts',
  'PUT',
  'admin/config',
  'admin',
  { brand: 'Aalishaan Ghar', phone: null, instagram: null, facebook: null },
  '',
  200,
  'Replace nulls with your actual details before sending. Sending null clears a contact.',
);
section = '5  •  Edit catalogue';
add('Create city', 'POST', 'admin/cities', 'admin', { name: 'Practice City' }, 'city', 201);
add('Rename city', 'PUT', 'admin/cities/{{city}}', 'admin', { name: 'Sample City' });
add(
  'Create area',
  'POST',
  'admin/areas',
  'admin',
  { city_id: '{{city}}', name: 'Central' },
  'area',
  201,
);
add('Edit area', 'PUT', 'admin/areas/{{area}}', 'admin', {
  city_id: '{{city}}',
  name: 'Central Park',
});
const project = {
  area_id: '{{area}}',
  name: 'Garden Residences',
  category: 'apartment',
  stage: 'New launch',
  description: 'Practice project',
  featured: true,
  published: true,
  start_price: 8500000,
  amenities: ['Pool', 'Gym'],
  perks: ['Covered parking'],
  photos: ['/media/p0.jpg', '/media/home1.jpg'],
  videos: ['/media/tour0.mp4'],
};
const unit = {
  label: '3 BHK',
  bhk: 3,
  size_value: 1720,
  size_unit: 'sq ft',
  plan_url: '/media/plan-0-1-0.svg',
  price: 8500000,
  available: 7,
  active: true,
};
add(
  'Create project',
  'POST',
  'admin/projects',
  'admin',
  project,
  'project',
  201,
  'Published projects appear once an active option is added.',
);
add('Add apartment', 'POST', 'admin/projects/{{project}}/units', 'admin', unit, 'unit', 201);
add('Edit project', 'PUT', 'admin/projects/{{project}}', 'admin', {
  ...project,
  name: 'Garden Residences Phase 2',
});
add('Change available units', 'PUT', 'admin/units/{{unit}}', 'admin', { ...unit, available: 6 });
add('Archive unit', 'DELETE', 'admin/units/{{unit}}', 'admin');
add('Archive project', 'DELETE', 'admin/projects/{{project}}', 'admin');
add(
  'Create empty area',
  'POST',
  'admin/areas',
  'admin',
  { city_id: '{{city}}', name: 'Empty block' },
  'emptyArea',
  201,
);
add('Delete empty area', 'DELETE', 'admin/areas/{{emptyArea}}', 'admin');
add('Create empty city', 'POST', 'admin/cities', 'admin', { name: 'Empty City' }, 'emptyCity', 201);
add('Delete empty city', 'DELETE', 'admin/cities/{{emptyCity}}', 'admin');
add('Buyer logout', 'POST', 'logout', 'buyer', {});
add('Admin logout', 'POST', 'logout', 'admin', {});
const base = 'http://127.0.0.1:4100/api/v1';
const folders = [...new Set(examples.map((x) => x.section))].map((name) => ({ name, item: [] }));
for (const x of examples) {
  const request = { method: x.method, url: '{{base}}/' + x.path, description: x.tip, header: [] };
  if (x.auth) request.header.push({ key: 'Authorization', value: 'Bearer {{' + x.auth + '}}' });
  if (x.body) {
    request.header.push({ key: 'Content-Type', value: 'application/json' });
    request.body = { mode: 'raw', raw: JSON.stringify(x.body, null, 2) };
  }
  const exec = [
    'pm.test("Expected HTTP status", () => pm.response.to.have.status(' + x.status + '));',
  ];
  if (x.save) {
    const key = ['admin', 'buyer', 'guest'].includes(x.save)
      ? 'token'
      : x.save === 'challenge'
        ? 'challenge_id'
        : 'id';
    exec.push(
      'if(pm.response.code === ' +
        x.status +
        ') pm.collectionVariables.set("' +
        x.save +
        '",pm.response.json().data.' +
        key +
        ');',
    );
    if (x.save === 'challenge')
      exec.push(
        'if(pm.response.json().data?.demo_code) pm.collectionVariables.set("code",pm.response.json().data.demo_code);',
      );
  }
  folders
    .find((f) => f.name === x.section)
    .item.push({
      name: x.name,
      request,
      event: [{ listen: 'test', script: { type: 'text/javascript', exec } }],
    });
}
const keys = ['base', 'password', 'code', ...new Set(examples.map((x) => x.save).filter(Boolean))];
writeFileSync(
  'Aalishaan.postman_collection.json',
  JSON.stringify(
    {
      info: {
        name: 'Aalishaan Ghar local practice',
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
      },
      variable: keys.map((key) => ({ key, value: key === 'base' ? base : '' })),
      item: folders,
    },
    null,
    2,
  ),
);
writeFileSync('lab/examples.json', JSON.stringify(examples, null, 2));
console.log(examples.length, 'examples');
