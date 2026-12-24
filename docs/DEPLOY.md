# Moving to a public API

This is a tested local starter. It has not been publicly deployed. The HTML prototype still uses its own fixtures. Do not expose the development server, demo codes or practice page to customers.

## 1. Prepare staging first

1. Create a private code repository. Include the files supplied in this package, excluding .env, data/, private keys, backups, logs and node_modules. Keep secrets out of mobile builds.
2. Choose a managed PostgreSQL database with encrypted connections, backups and a tested restore path. Use separate databases and credentials for staging and production. Grant the migration identity only the schema rights it needs. Run the API with restricted data access.
3. Choose a Node 24 host with a stable HTTPS domain, private configuration variables and one-off commands for migrations and admin creation. The included Dockerfile is an optional starting point and was not built here. A native Node service can use npm ci --omit=dev and npm start.
4. Create a Twilio Verify service configured for six-digit SMS codes. Confirm India delivery and sender requirements with your provider, configure spending alerts and abuse protection and test real delivery with consent. The app itself expires codes in five minutes. Only the simulated adapter was tested here. No credentials or SMS credits are provided.
5. Put real photos, video and plans in managed object storage with HTTPS delivery. For video, check byte-range support. Allow only approved, stable URLs and supported content types. The app returns URLs, not signed uploads. Protect any media you do not want public separately. Render SVG via a suitable Flutter SVG renderer, or use PNG plans.

## 2. Inject server settings

Use the host's secret manager. Do not put these values in the Flutter application, a public repository or a support screenshot.

| Variable | Value |
| --- | --- |
| NODE_ENV | production |
| DATABASE_URL | postgresql://user:encoded_password@database-host:5432/dbname using the host name on the TLS certificate. URL-encode credentials and omit query parameters. |
| PG_CA_FILE | Optional absolute path to a private provider CA file. TLS certificate checking is on. |
| OTP_MODE | twilio |
| TWILIO_ACCOUNT_SID | Account SID starting with AC |
| TWILIO_AUTH_TOKEN | Server-only account secret |
| TWILIO_VERIFY_SERVICE_SID | Verification service SID starting with VA |
| ADMIN_EMAIL | Your own private business login address. Required during admin creation. |
| PORT | Service port supplied by host, otherwise 4100 |

Production startup requires the database and SMS configuration. Production disables sample seeding, local media serving and the browser practice page. Never run development mode behind a public tunnel. Only run setup on your own machine.

## 3. Create the live schema

Run these in your private hosting environment with the settings above, from the package root.

```bash
npm ci --omit=dev
npm run migrate
npm run admin
npm start
```

The admin command prints a password. Use an interactive private terminal, not a public deployment log. Do not repeat it on every deploy. Store the password privately. Use a restricted channel for password rotation.

Each deployment after the first should apply pending migrations once before starting the revised app. Review migrations, back up first, deploy backward-compatible changes and test rollback or restore in staging. Include health checks at /api/v1/health. No automatic conversion of NestKey SQLite files or local demo data is included. Import only verified real data, using the admin endpoints on the staging database first. Do not copy the local data folder to a PostgreSQL host.

## 4. Prepare the mobile release

- Configure the hosting gateway to require HTTPS. Keep database access on a private network where possible. Set sensible request limits and timeouts. The current Express IP limit defaults to the immediate peer. If a reverse proxy fronts the service, configure trusted proxy IP ranges for that deployment and verify the resolved client IP. Do not blindly trust forwarded headers. Before horizontal scaling, use a shared rate limiter or gateway controls for IP limits. The per-mobile SMS limits are already stored in PostgreSQL.
- Add provider-level SMS fraud protection and admin MFA or a protected admin gateway before real launch. Add monitoring that records request IDs without passwords, codes, mobile numbers, personal details or tokens. Review hardware capacity and load-test sign-in and queries. Current saved homes and customer enquiry lists return all entries for one user.
- Confirm the actual payment schedule, prices, approved plans, ownership of photos and availability. All bundled project data are fictional. The callback endpoint records a task only. Connect a CRM or notification system if needed.
- Provide privacy notices, consent records, retention/deletion workflows and support channels appropriate to your deployment. This demo checks the consent flag but does not maintain a versioned consent audit trail. Review applicable obligations before collecting real information. Set a retention policy for leads and enquiries.
- Test a verified phone, wrong and expired codes, a rejected buyer request for admin data, database downtime, provider errors, private callbacks, saved homes and expired sessions. Test on Android and iOS using the hosted build. The Docker image, live SMS delivery and signed app builds still need deployment-specific checks.
- Send the release app only the HTTPS base URL. Set the release app's Android internet permission and disable development cleartext exceptions. Use protected storage for a persisted token. Do not include or log the OTP demo field in the release app.

## References

- https://pglite.dev/docs/
- https://node-postgres.com/features/ssl
- https://www.twilio.com/docs/verify/api/verification
- https://www.twilio.com/docs/verify/api/verification-check
- https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
