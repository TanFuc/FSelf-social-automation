import pg from 'pg';
import { loadConfig, r2Status } from './config.js';
import { runPoller } from './telegram.js';
import { createAppServer } from './server.js';

const cfg = loadConfig();
const pool = new pg.Pool({ connectionString: cfg.DATABASE_URL, max: 5 });
const server = createAppServer(pool, cfg);

server.listen(cfg.PORT, '0.0.0.0', () => {
  process.stdout.write(JSON.stringify({
    ts: new Date().toISOString(),
    level: 'info',
    event: 'listening',
    port: cfg.PORT,
    r2_status: r2Status(cfg)
  }) + '\n');
});

const abort = new AbortController();
if (cfg.TELEGRAM_MODE === 'cloud_poll') {
  runPoller(pool, cfg, abort.signal).catch(() => {
    process.stderr.write(JSON.stringify({ ts: new Date().toISOString(), level: 'error', event: 'poller_stopped' }) + '\n');
    process.exitCode = 1;
    server.close();
  });
}

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    abort.abort();
    server.close();
    void pool.end();
  });
}
