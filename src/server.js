import { settings, open } from './db.js';
import { createApp } from './app.js';
const config = settings();
const db = await open(config);
try {
  await db.one('SELECT id FROM settings WHERE id=1');
} catch {
  console.error(config.live ? 'Run npm run migrate first.' : 'Run npm run setup first.');
  await db.close();
  process.exit(1);
}
async function cleanup() {
  await db.query('DELETE FROM sessions WHERE expires_at<=now()');
  await db.query('DELETE FROM challenges WHERE expires_at<=now()');
  await db.query("DELETE FROM sms_limits WHERE last_sent<now()-interval '2 hours'");
  await db.query(
    "DELETE FROM people WHERE role='guest' AND created_at<now()-interval '1 day' AND NOT EXISTS(SELECT 1 FROM sessions WHERE person_id=people.id)",
  );
}
await cleanup();
const clock = setInterval(() => cleanup().catch(() => console.error('Cleanup failed')), 600000);
const server = createApp(db, config).listen(config.port, config.host, () => {
  console.log(
    config.live
      ? 'Aalishaan Ghar API running'
      : 'Open http://127.0.0.1:' + config.port + '/api/v1/health',
  );
});
function stop() {
  clearInterval(clock);
  server.close(async () => {
    await db.close();
    process.exit(0);
  });
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
