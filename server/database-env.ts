import { existsSync } from 'node:fs';
import path from 'node:path';
import { loadEnvFile } from 'node:process';

let rootEnvLoaded = false;

/** Loads the single root `.env` file once for standalone Node and Prisma CLI entry points. */
export function loadRootEnv() {
  if (rootEnvLoaded) return;
  rootEnvLoaded = true;
  const rootEnvPath = path.resolve(process.cwd(), '.env');
  if (existsSync(rootEnvPath)) {
    loadEnvFile(rootEnvPath);
  }
}

export function validateDatabaseUrl(raw: string | undefined, settingName: string): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${settingName} must be a valid PostgreSQL URL.`);
  }
  const dbName = parsed.pathname.slice(1);
  if (!['postgresql:', 'postgres:'].includes(parsed.protocol) || !parsed.hostname || !dbName) {
    throw new Error(`${settingName} must specify a PostgreSQL host and database name.`);
  }
  return value;
}

export function databaseUrls() {
  loadRootEnv();
  return {
    url: validateDatabaseUrl(process.env.DATABASE_URL, 'DATABASE_URL'),
    shadowDatabaseUrl: validateDatabaseUrl(process.env.SHADOW_DATABASE_URL, 'SHADOW_DATABASE_URL'),
  };
}

export function requireDatabaseUrl(): string {
  const { url } = databaseUrls();
  if (!url) {
    throw new Error('DATABASE_URL is not configured.');
  }
  return url;
}
