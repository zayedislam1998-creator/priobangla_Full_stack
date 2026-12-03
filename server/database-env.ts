import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';

export function databaseUrls() {
  if (existsSync('.env.local')) loadEnvFile('.env.local');

  const password = process.env.DB_PASSWORD;
  const localUrl = (database: string) =>
    'postgresql://priobangla_app:' + encodeURIComponent(password ?? '') + '@127.0.0.1:5432/' + database;

  return {
    url: process.env.DATABASE_URL || (password ? localUrl('priobangla_dev') : undefined),
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL ||
      (!process.env.DATABASE_URL && password ? localUrl('priobangla_shadow') : undefined),
  };
}
