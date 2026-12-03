import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
export type Config = { host: '127.0.0.1'; port: number; dataDirectory: string };

export function readConfig(env: Record<string, string | undefined>): Config {
  if(env.HOST && env.HOST!=='127.0.0.1') throw new Error('HOST must be 127.0.0.1');
  if(env.DATABASE_URL) throw new Error('DATABASE_URL is unsupported; local startup uses SQLite');
  const rawPort = env.PORT ?? '0';
  const port = Number(rawPort);
  if (!/^\d+$/.test(rawPort) || !Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be an integer between 0 and 65535');
  }
  return {host:'127.0.0.1',port,dataDirectory:resolve(env.ACB_DATA_DIR??join(env.LOCALAPPDATA??join(homedir(),'.local','share'),'AI-Collaboration-Board','data'))};
}
