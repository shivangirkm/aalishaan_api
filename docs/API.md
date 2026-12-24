# Screen and API guide

Base URL for Mac and iOS Simulator is http://127.0.0.1:4100/api/v1. Android Studio Emulator uses http://10.0.2.2:4100/api/v1. A physical Android phone connected via USB debugging can use `adb reverse tcp:4100 tcp:4100` with the loopback URL. Physical iOS devices need a reachable development HTTPS server. Allow local HTTP only in debug builds. Use HTTPS in release builds.

Use JSON bodies and Content-Type application/json. For protected routes, send `Authorization: Bearer <token>`. Session duration is 24 hours. Media URLs beginning with /media are relative to the server root, outside /api/v1. File and HTML responses are not JSON.

## Mobile screen contracts

| Screen | Method and path | Access and use |
| --- | --- | --- |
| Startup | GET /health, GET /config | Public. Config includes contacts, property categories, stages, budget choices and INR. Hide missing links. |
| Choose city | GET /cities?q=dera | Public. Omit q for all. |
| Area selection | GET /cities/1/areas | Public. Use city ID and display project counts. |
| Discover and featured | GET /projects?city_id=1&featured=true | Public. Use cover and start_price. |
| Search and filters | GET /projects | Public. Optional city_id, area_id, category, bhk, stage, featured, q, max_price, page, limit, sort. |
| Project, photos, video, plan and perks | GET /projects/1 | Public. photos, videos, amenities, perks plus units with plan_url. |
| Apartment choices | GET /projects/1 | Group units by bhk. These examples contain 2, 3 and 4 BHK. |
| Shops | GET /projects/2 | Group units by floor_no then show unit_no. Zero means ground. |
| Plots and industrial land | GET /projects/3 and /projects/4 | Display size_value with size_unit. |
| Guest | POST /sessions/guest | Public. Send {}. Cache data.token before saving or requesting OTP. |
| Favourites | PUT /saved/1, DELETE /saved/1, GET /saved | Guest or buyer. Use project ID. Guest saves expire with the account unless verified. |
| Lead form or returning sign-in | POST /otp/request | Guest. See JSON below. Repeat with same inputs after cooldown to resend. |
| Verification | POST /otp/verify | Guest. Replace guest token with data.token. One verified session can view all active units. |
| Detailed pricing | GET /units/1/details | Buyer or admin. Contains exact price, available count and payment_schedule. |
| Request a call | POST /enquiries | Buyer. Supply unit_id and optional message. This records a task for staff. |
| My enquiries | GET /enquiries | Buyer. Only this account’s requests. Reload when the screen resumes. |
| Profile and sign out | GET /me, POST /logout | Any valid session. Remove stored token after logout. |
| In-app admin login | POST /admin/login | Email and password. Route by data.user.role. The API checks every admin action. |

Categories are apartment, shop, plot and industrial. Stages are Ready to move, Under construction and New launch. Sort supports featured, newest, price_asc and price_desc. Page starts at 1, limit defaults to 20 with maximum 50. A budget of 1 crore is 10000000. The budget filter uses public starting price even with a BHK filter. This prevents probing hidden unit prices. Use meta.has_more to load the next page. An empty list is a successful response.

## Example lead request

```json
{"name":"Demo Buyer","city":"Mohali","mobile":"9000000000","consent":true,"unit_id":1}
```

Here city is where the visitor lives. Include unit_id when unlocking a home. The server accepts an Indian 10-digit number or +91 prefix. Capture consent from an unchecked checkbox. The demo never sends SMS. In production, use the actual received code. The six-digit code is a string.

```json
{"challenge_id":"copy the UUID from data.challenge_id","code":"123456"}
```

A new request replaces the previous challenge for that guest. Five minutes or five attempts, whichever comes first. Verification consumes the challenge. A returning buyer sees existing favourites and requests for their verified phone. Their submitted name and city replace the previous profile values.

## Standard envelopes

A typical successful health check returns HTTP 200.

```json
{"status":1,"code":200,"message":"OK","data":{"ready":true},"error":null,"meta":{},"request_id":"example-uuid"}
```

A missing session returns HTTP 401.

```json
{"status":0,"code":401,"message":"Start a session or sign in again.","data":null,"error":{"key":"SESSION_REQUIRED","fields":{}},"meta":{},"request_id":"example-uuid"}
```

| HTTP | Flutter action |
| --- | --- |
| 200, 201 | Read data. A successful logout returns null. |
| 400, 413, 415 | Fix malformed JSON, reduce payload or correct encoding. |
| 401 | SESSION_REQUIRED means sign in again. INVALID_CREDENTIALS means correct the login. |
| 403 | Guest needs OTP for details. Buyers cannot access admin endpoints. |
| 404 | Refresh listing or check path. |
| 409 | Check error.key for DUPLICATE, RELATED_RECORD, ALREADY_REQUESTED or CATEGORY_FIXED. |
| 410 | Request a fresh code. |
| 422 | Map error.fields to inputs or show INVALID_OTP beside the code field. |
| 429 | Wait for cooldown. Avoid automatic resends. |
| 500, 503 | Show a retry option and request_id. Check existing enquiries before repeating a write. |
| Client-only code 0 | No usable API response. Check network, timeout or server URL. |

## Admin screens

All routes below require the admin token. See editable example bodies in the local practice page. IDs are numbers.

| Screen | Routes relative to /api/v1/admin |
| --- | --- |
| Overview | GET /dashboard. Totals include archived inventory. |
| Business contact | PUT /config with brand, phone, instagram and facebook |
| Manage locations | POST /cities, PUT or DELETE /cities/:id. Repeat with /areas and include city_id. Read the public lists. Only empty locations can be removed. |
| Project list and edit | GET /projects, GET /projects/:id, POST /projects, PUT or DELETE /projects/:id |
| Inventory | POST /projects/:id/units, PUT or DELETE /units/:id. Get the complete list in GET /projects/:id. |
| Leads and callbacks | GET /leads, GET /enquiries. PATCH /leads/:id or /enquiries/:id with {"status":"contacted"}. Leads start as new. Callbacks start as requested. Both can become contacted or closed. |
| Buyer directory | GET /users. Excludes passwords and admins. |

Admin lists accept page and limit. DELETE for projects and units hides them. Restore by PUT with published or active set to true. Never repurpose an existing unit or project for a different property. Create a new record to preserve historical references. Unit labels must be unique within each project. Example bodies follow.

```json
{"label":"3 BHK","bhk":3,"size_value":1680,"size_unit":"sq ft","price":10000000,"available":4,"plan_url":"/media/plan-0-1-0.svg","active":true}
```

```json
{"label":"Shop G-05","floor_no":0,"unit_no":"G-05","size_value":560,"size_unit":"sq ft","price":7600000,"available":1,"plan_url":"/media/plan-1-0-0.svg","active":true}
```

```json
{"label":"150 square yards","size_value":150,"size_unit":"sq yd","price":7500000,"available":5,"plan_url":"/media/plan-2-1-0.svg","active":true}
```

Industrial units follow the plot format using acre. The demo drawings are schematic. Ensure each live option links to the correct plan. Stock is informative, no reservations are made. The sample payment split is global. Confirm it with your business before displaying it.

## Flutter code

Copy flutter/aalishaan_api.dart into lib/ in your Flutter Android or iOS project and import it. It uses dart:io. Keep a single instance for each active role. This is an HTTP client, not a replacement Flutter UI. Sessions are in memory. Use platform-protected storage if you later persist them.

```dart
final api = AalishaanApi();
final cities = (await api.cities())['data'];
final results = await api.projects({'city_id': '1', 'category': 'apartment'});
final first = results['data'].first;
final detail = (await api.project(first['id']))['data'];
final coverUrl = api.media(detail['photos'].first).toString();
await api.guest();
await api.save(first['id'], true);
```

In a real screen handle empty lists before using first. On form submission call requestOtp, keep data.challenge_id and pass it together with the user's code to verify. Never read demo_code in release code.

```dart
try {
  final result = await api.details(unitId);
  final amount = result['data']['price'];
  // Update your state with amount.
} on ApiFailure catch (e) {
  // e.code, e.key, e.message, e.fields and e.requestId are available.
}
```

Run `dart flutter/demo.dart` from the project root with the local server running to exercise the API using fictional data. It creates a test buyer, saved project and lead. Wait 60 seconds before repeating. Use `flutter run --dart-define=API_BASE_URL=https://your-host.example/api/v1/` with your own hosted address. The existing NestKey client has a different contract.
