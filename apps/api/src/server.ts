import pg from 'pg';
import { buildApp } from './app.ts';
import { readConfig } from './config.ts';

const config = readConfig(process.env);
const pool = config.databaseUrl ? new pg.Pool({
  connectionString: config.databaseUrl,
  max: 5,
  connectionTimeoutMillis: 2000,
  query_timeout: 2000,
  statement_timeout: 2000,
}) : undefined;

const app = buildApp({
  logger: true,
  ...(pool ? { checkDatabase: async () => { await pool.query('SELECT 1'); } } : {}),
});

pool?.on('error', () => app.log.warn('Database connection unavailable'));
app.addHook('onClose', async () => { await pool?.end(); });
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().catch(() => {
      process.exitCode = 1;
    });
  });
}

try {
  await app.listen({ host: config.host, port: config.port });
} catch {
  app.log.error('API startup failed');
  await app.close();
  process.exitCode = 1;
}
