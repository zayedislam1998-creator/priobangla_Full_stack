import type { User } from '../types';
import type { Prisma } from './generated/prisma/client.ts';

export const memberFields = {
  id: true, email: true, createdAt: true, status: true,
  profile: { select: { displayName: true, phone: true, address: true } },
  roles: { select: { role: { select: { key: true } } } },
  membership: { select: { number: true, planId: true, startedAt: true, expiresAt: true } },
} as const satisfies Prisma.AccountSelect;

export function accountView(account: Prisma.AccountGetPayload<{select: typeof memberFields}>): User {
  const administrator = account.roles.some(item => item.role.key === 'administrator');
  const manager = account.roles.some(item => item.role.key === 'manager');
  const editor = account.roles.some(item => item.role.key === 'editor');
  const staff = administrator || manager || editor;
  const membership = account.membership;
  return {
    id: account.id, email: account.email, name: account.profile?.displayName || account.email,
    role: administrator ? 'Administrator' : manager ? 'Manager' : editor ? 'Editor' : 'Member',
    status: account.status === 'DISABLED' ? 'Disabled' : staff ? 'Active' : !membership ? 'Pending' : membership.expiresAt && membership.expiresAt <= new Date() ? 'Expired' : 'Active',
    membershipId: membership?.number ?? '', packageId: membership?.planId,
    joinDate: (membership?.startedAt ?? account.createdAt).toISOString(),
    renewalDate: membership?.expiresAt?.toISOString() ?? '',
    phone: account.profile?.phone ?? undefined, address: account.profile?.address ?? undefined,
  };
}

export function membershipExpiry(from: Date, cycle: string) {
  if (cycle === 'One-time') return null;
  const end = new Date(from);
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + (cycle === 'Yearly' ? 12 : 1));
  const endOfMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, endOfMonth));
  return end;
}
