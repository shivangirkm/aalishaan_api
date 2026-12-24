const $ = (id) => document.getElementById(id);
const vars = {};
let list, current;
function select(item) {
  current = item;
  $('group').value = item.section;
  $('links').replaceChildren();
  for (const example of list.filter((e) => e.section === item.section)) {
    const button = document.createElement('button');
    button.textContent = example.name;
    button.onclick = () => select(example);
    if (example === item) button.className = 'active';
    $('links').append(button);
  }
  $('links').querySelector('.active').scrollIntoView({ block: 'nearest' });
  $('method').textContent = item.method + '  ·  ' + (item.auth || 'public');
  $('path').value = item.path.replace(/{{(\w+)}}/g, (m, k) => vars[k] ?? m);
  $('title').textContent = item.name;
  $('tip').textContent = item.tip;
  $('input').hidden = !item.body;
  $('secret').hidden = item.save !== 'admin';
  $('pw').value = '';
  $('body').value = item.body
    ? JSON.stringify(item.body, null, 2).replace(/{{(\w+)}}/g, (m, k) => vars[k] ?? m)
    : '';
  $('json').textContent = 'Your JSON will appear here.';
  $('result').textContent = 'Response';
}
$('run').onclick = async () => {
  const x = current;
  try {
    $('run').disabled = true;
    const url = new URL('/api/v1/' + $('path').value, location.origin);
    if (
      url.origin !== location.origin ||
      !url.pathname.startsWith('/api/v1/') ||
      url.href.includes('%7B')
    )
      throw Error('Choose an API path and run the preceding examples first.');
    const headers = { 'Content-Type': 'application/json' };
    if (x.auth) {
      if (!vars[x.auth])
        throw Error(
          'Complete ' + x.auth + ' sign-in first. Start with the first example in that lesson.',
        );
      headers.Authorization = 'Bearer ' + vars[x.auth];
    }
    const body = x.body ? JSON.parse($('body').value) : undefined;
    if (x.save === 'admin') {
      body.password = $('pw').value;
      $('pw').value = '';
    }
    const r = await fetch(url, { method: x.method, headers, body: JSON.stringify(body) });
    const data = await r.json();
    if (r.ok && x.save) {
      vars[x.save] = data.data.token ?? data.data.challenge_id ?? data.data.id;
      if (x.save === 'challenge') vars.code = data.data.demo_code;
      if (data.data.token) data.data.token = '[saved privately in this tab]';
    }
    if (x === current) {
      $('result').textContent =
        'HTTP ' +
        r.status +
        '  ·  ' +
        (r.status === x.status ? 'Expected result' : 'Check response');
      $('json').textContent = JSON.stringify(data, null, 2);
      $('json').scrollTop = 0;
    }
  } catch (e) {
    $('result').textContent = 'Check request';
    $('json').textContent = e.message;
  } finally {
    $('run').disabled = false;
  }
};
fetch('examples.json')
  .then((r) => r.json())
  .then((items) => {
    list = items;
    for (const group of new Set(items.map((x) => x.section)))
      $('group').add(new Option(group, group));
    $('group').onchange = () => select(items.find((x) => x.section === $('group').value));
    $('next').onclick = () => select(list[(list.indexOf(current) + 1) % list.length]);
    select(items[0]);
  });
