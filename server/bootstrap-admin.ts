import { getDatabase } from './database.ts';

export class AdminAlreadyExistsError extends Error {
  constructor() {
    super('An administrator already exists.');
  }
}

export const administratorRole = 'administrator';

export async function createFirstAdmin(email: string, displayName: string, passwordHash: string) {
  return getDatabase().$transaction(async transaction => {
    // Lock the role so simultaneous runs cannot both bootstrap an account.
    const role = await transaction.role.upsert({
      where: { key: administratorRole },
      create: { key: administratorRole, label: 'Administrator' },
      update: { label: 'Administrator' },
    });

    const assigned = await transaction.accountRole.findFirst({
      where: { roleId: role.id },
      select: { accountId: true },
    });
    if (assigned) throw new AdminAlreadyExistsError();

    const account = await transaction.account.create({ data: { email, passwordHash }, select: { id: true, email: true } });
    await transaction.profile.create({ data: { accountId: account.id, displayName } });
    await transaction.accountRole.create({ data: { accountId: account.id, roleId: role.id } });
    return { email: account.email };
  });
}
