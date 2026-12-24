# Aalishaan Ghar • Start here

Your Flutter app will send requests to Node.js on port 4100. Express selects the route, checks the account and input, then reads or writes PostgreSQL data and returns JSON. Your phone never needs a database password.

This is a separate project. Keep your existing NestKey app on port 3000. There is no need to import its SQLite file. You can run both APIs at once.

## First run on Shivangi’s Mac

1. Unzip Aalishaan-API.zip. Place the extracted **Aalishaan-API** folder in **Documents → Backend**. The folder containing package.json is the project root.
2. Open this folder in VS Code. Open Terminal → New Terminal. Node 24.5.0 is sufficient for local practice. No Docker, separate database installation, SMS account or hosting is required.
3. Run these commands one line at a time.

```bash
cd /Users/shivangimittal/Documents/Backend/Aalishaan-API
npm ci
npm run setup
npm run admin
npm start
```

| Command | What you just did |
| --- | --- |
| npm ci | Installed the exact dependencies in package-lock.json |
| npm run setup | Created data/ with embedded PostgreSQL, applied SQL migrations and loaded 8 cities, 24 areas, 96 projects and 504 options |
| npm run admin | Generated a private password for admin@aalishaan.test. Store it in your password manager. Do not send it in chat or screenshots. |
| npm start | Started the API. Leave that terminal open. |

**Start here in Chrome** — [Interactive API practice](http://127.0.0.1:4100/lab/). Choose **Health check → Send request**. HTTP 200 with ready set to true confirms a working connection. The lab uses your actual local database. Only enter fictional details.

- [All cities](http://127.0.0.1:4100/api/v1/cities)
- [Zirakpur areas](http://127.0.0.1:4100/api/v1/cities/1/areas)
- [Apartments with a 3 BHK option](http://127.0.0.1:4100/api/v1/projects?city_id=1&category=apartment&bhk=3)
- [Apartment layouts](http://127.0.0.1:4100/api/v1/projects/1) and [shop floors and units](http://127.0.0.1:4100/api/v1/projects/2)

The next day, just run `npm start` in the same folder. Use Control+C to stop the server. Run only one local database process at a time. **Stop the server before running setup, inspect, migrate or admin.** Stop first and use `npm run admin -- --reset` if you forget the password. Reset revokes existing admin sessions.

## First lesson • follow one customer

1. In **Explore**, try **Find cities**. Replace zir with moha. The server filters cities by name. In **Project and layouts**, find units[0].id. This is a unit ID. The project ID identifies the whole development.
2. Choose **Buyer journey** and start at **Start as guest**. Click **Send request**, then **Next example** for each step. The tab keeps the token for you. Save a home. A guest can browse and save without sharing a phone number.
3. **Request OTP** uses example details. Locally, the response includes a demo code. **Verify OTP** copies it automatically. No SMS is sent. A correct code replaces the guest session with a verified buyer session. Favourites move across. Returning buyers can verify with the same number to recover previous activity. Omit unit_id for sign-in without a project.
4. **Unlock price & stock** shows the private price, availability and payment schedule. Verification with a unit records a lead. Unlocking other units adds leads for them. **Request callback** creates a separate enquiry. It does not call anyone. Repeat submissions return 409 while an enquiry is open.
5. **Learn from errors** deliberately runs invalid requests. A red flag in your own app should depend on the HTTP status and error.key. The lab marks expected errors as successful exercises.
6. **Admin → Admin sign-in** uses the generated password. Open **View leads**, **View enquiries** and **Update callback status**. In the same tab go back to **Buyer journey → My enquiries** to see the change. The lab maintains separate buyer and admin tokens.
7. Stop the server. Run `npm run inspect` to view counts and example prices. Restart with `npm start`. The buyer activity persists in data/. The lab variables clear on reload.

## Change content without editing code

Sign in under **Admin**. Choose **Edit catalogue**. Follow Create city → Create area → Create project → Add apartment. The lab uses IDs from earlier responses. It also includes edit, archive and deletion examples. Use new names on repeated attempts. Existing names can return 409. A listing is visible when published and at least one unit is active.

- To update business details, choose **Admin → Update business contacts**. Replace null with quoted strings for your phone, Instagram profile and Facebook page. Sending null clears a field. Use your real information only after moving to a suitably secured environment.
- To edit an existing project, load it using **Admin → Load a project for editing**. Use **Edit project**, change the path to the correct ID and copy the project's fields excluding id, units and updated_at. PUT replaces the editable fields. Use a disposable project for practice.
- Use **Change available units** to edit price, availability and unit details. Reset the path to the actual unit ID first. Prices are whole rupees. Update the public starting price separately when necessary.
- Media are stored as URLs. Use bundled /media paths in development. For live listings upload your own licensed files to object storage and save their HTTPS links. The backend does not accept binary uploads.

## How the database works

| Table | What one row represents |
| --- | --- |
| cities → areas → projects → units | A city contains areas. Each area contains projects. A unit represents one apartment size, shop, plot size or land option. |
| people | Guest, buyer or admin. Buyers are identified by verified mobile number. |
| sessions | A hashed token linked to one person with an expiry |
| challenges, sms_limits | Temporary verification state and send limits |
| favourites | One saved project per person |
| leads | One verified expression of interest per person and unit |
| enquiries | A callback request with a status history limited to its current state and timestamps |
| settings | Brand name, contact number and social URLs |
| migrations | Which SQL updates have already run |

Open migrations/001_initial.sql to see CREATE TABLE and foreign keys. The second migration is an example of changing a column safely. Do not edit applied migrations. Add a sequential file such as 003_add_locality.sql, stop the local server and run `npm run migrate`. First back up the stopped data folder and test changes on a copy. Setup seeds only if cities is empty. Editing scripts/seed.js does not change existing records.

## Create your first API

Open src/catalog.js. Inside the catalog function, immediately above the health route, add this read-only route.

```js
api.get('/cities/:id/count', async (req, res) => {
  const cityId = id.parse(req.params.id);
  found(await db.one('SELECT id FROM cities WHERE id=$1', [cityId]));
  const result = await db.one(
    'SELECT count(*)::int AS total ' + joins +
    ' WHERE ' + visible + ' AND c.id=$1',
    [cityId]
  );
  reply(res, result, 'City project count');
});
```

Start with `npm run dev` instead of npm start for automatic restart on save. Open http://127.0.0.1:4100/api/v1/cities/1/count. A fresh database returns total 12. Try /cities/99999/count to see 404, then /cities/abc/count to see 422. The placeholder $1 receives a bound value. The shared visible condition excludes archived projects. No table change was needed.

## Files to open next

- **docs/API.md** maps mobile screens to methods, requests, errors and Flutter calls.
- **docs/DEPLOY.md** explains hosted PostgreSQL, SMS, migration and launch checks.
- **Aalishaan.postman_collection.json** contains the same 51 practice requests. Import it into a private Postman workspace. Set password as a local collection variable. Use the folders in order against a fresh demo DB. Scripts store tokens, codes and IDs. Clear variables before sharing. Never run the demo collection against production.
- **src/app.js** mounts the API and normalises errors. **src/shared.js** contains validation, response helpers, category names, budget amounts and the example payment split.
- **src/auth.js**, **src/customer.js**, **src/admin.js** handle verification, customer actions and admin permissions. **src/inventory.js** contains listing and unit validation. **scripts/examples.js** builds the practice page data and collection. Run `node scripts/examples.js` after editing examples.
- **npm test** uses an isolated in-memory database. One test deliberately simulates a server failure and logs a request ID. Look at the final pass/fail counts.

## Common setup problems

| Symptom | What to do |
| --- | --- |
| Cannot find package.json | Run pwd and ls. Change into the folder that contains package.json. |
| Cannot connect | Confirm the server is running and open the health link on your Mac. |
| Port 4100 is busy | Run PORT=4101 npm start and change the port in Chrome, Flutter and Postman. |
| 401 after verification | Use the new buyer token. The guest token has been revoked. |
| 429 when requesting OTP | Wait at least 60 seconds. At most five sends per number per hour. |
| Admin already exists | Skip npm run admin on later starts. Use the reset command only if needed. |
| Another process is using the DB | Stop the previous server. Do not delete the data directory. |
