import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { AdminAlreadyExistsError, administratorRole, createFirstAdmin } from './bootstrap-admin.ts';
import { databaseUrls } from './database-env.ts';
import { getDatabase } from './database.ts';
import { hashPassword } from './passwords.ts';

class AdminInputError extends Error {}

let db: ReturnType<typeof getDatabase> | undefined;

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new AdminInputError('Run this command in an interactive terminal.');
  }

  const vps = process.argv[2] === '--vps';
  let confirmedDatabase: string | undefined;

  let hideInput = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!hideInput) process.stdout.write(chunk);
      done();
    },
  });
  const terminal = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  const secret = async (prompt: string) => {
    process.stdout.write(prompt);
    hideInput = true;
    try {
      return await terminal.question('');
    } finally {
      hideInput = false;
      process.stdout.write('\n');
    }
  };

  try {
    if (vps) {
      const url = (await secret('VPS DATABASE_URL (hidden): ')).trim();
      const target = URL.parse(url);
      try { confirmedDatabase = decodeURIComponent(target?.pathname.slice(1) ?? ''); }
      catch { throw new AdminInputError('The database name in the PostgreSQL URL is invalid.'); }
      if (!target || !['postgresql:', 'postgres:'].includes(target.protocol) ||
          !target.hostname || !confirmedDatabase || Buffer.byteLength(confirmedDatabase) > 63 || /[\/\x00-\x1f\x7f]/.test(confirmedDatabase) ||
          Array.from(target.searchParams.keys()).some(key => ['host', 'port', 'database', 'dbname', 'user', 'password'].includes(key.toLowerCase()))) {
        throw new AdminInputError('Expected a PostgreSQL URL with an explicit host and database name.');
      }
      const destination = target.host + target.pathname;
      if ((await terminal.question(`Target: ${destination}. Type the database name to confirm: `)) !== confirmedDatabase) {
        throw new AdminInputError('Cancelled. No changes made.');
      }
      process.env.DATABASE_URL = url;
    } else {
      const { url } = databaseUrls();
      const target = url ? new URL(url) : null;
      if (!target || target.hostname !== '127.0.0.1' || target.port !== '5432' || target.pathname !== '/priobangla_dev') {
        throw new AdminInputError('This command requires the local priobangla_dev database.');
      }
    }
    db = getDatabase();
    if (confirmedDatabase) {
      const [connected] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
      if (connected?.name !== confirmedDatabase) throw new AdminInputError('Connected database does not match the confirmed name.');
    }
    if (await db.accountRole.findFirst({ where: { role: { key: administratorRole } }, select: { accountId: true } })) {
      throw new AdminInputError('An administrator already exists.');
    }

    const email = (await terminal.question('Administrator email: ')).trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AdminInputError('Enter a valid email address.');
    }

    const name = (await terminal.question('Display name: ')).trim();
    if (!name || name.length > 160) throw new AdminInputError('Enter a display name of 1 to 160 characters.');

    const password = await secret('New admin password (hidden): ');
    if (password.length < 12 || password.length > 256) {
      throw new AdminInputError('Use an admin password of 12 to 256 characters.');
    }
    if (password !== await secret('Repeat admin password (hidden): ')) {
      throw new AdminInputError('The passwords do not match.');
    }

    const account = await createFirstAdmin(email, name, await hashPassword(password));
    console.log('Administrator created:', account.email);
  } finally {
    terminal.close();
  }
}

try {
  await main();
} catch (error) {
  const code = typeof error === 'object' && error && 'code' in error ? error.code : null;
  const promptError = error instanceof AdminInputError || error instanceof AdminAlreadyExistsError;
  const message = code === 'P2002' ? 'An account with this email already exists.'
    : promptError ? error.message
    : 'Could not create the administrator. Check the database connection and migrations.';
  console.error(message);
  process.exitCode = 1;
} finally {
  await db?.$disconnect();
}
