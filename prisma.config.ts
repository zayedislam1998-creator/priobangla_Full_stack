import { defineConfig } from 'prisma/config';
import { databaseUrls } from './server/database-env';

const datasource = databaseUrls();
if (datasource.url && datasource.url === datasource.shadowDatabaseUrl) {
  throw new Error('Development and shadow database URLs must differ.');
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource,
});
