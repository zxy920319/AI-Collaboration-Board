export type Config = { host: string; port: number; databaseUrl?: string };

export function readConfig(env: Record<string, string | undefined>): Config {
  const rawPort = env.PORT ?? '3000';
  const port = Number(rawPort);
  if (!/^\d+$/.test(rawPort) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  const config: Config = { host: env.HOST || '127.0.0.1', port };
  if (env.DATABASE_URL) {
    try {
      const url = new URL(env.DATABASE_URL);
      if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) throw new Error();
    } catch {
      throw new Error('DATABASE_URL must be a PostgreSQL connection URL');
    }
    config.databaseUrl = env.DATABASE_URL;
  }
  return config;
}
