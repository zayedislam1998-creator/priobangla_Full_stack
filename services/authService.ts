import { localRequest } from './libraryApi.ts';
import { syncClient } from './syncClient.ts';
import type { User, MembershipPackage } from '../types';

export type AppRole = 'administrator' | 'manager' | 'editor' | 'member';

export function requireCredentialTransport() {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    throw new Error('Open the HTTPS address before sending account or payment credentials.');
  }
}

async function authRequest<T>(route: string, body?: object): Promise<T> {
  if (route === 'login' || route === 'register') requireCredentialTransport();
  const response = await fetch('/api/auth/' + route, {
    cache: 'no-store',
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error(result?.error || 'The local sign-in service is unavailable.');
  }
  return result as T;
}

export const authService = {
  init: () => {},

  login: async (email: string, password: string) => {
    const user = await authRequest<User>('login', { email, password });
    syncClient.resetSession();
    return user;
  },

  register: async (name: string, email: string, password: string) => {
    const user = await authRequest<User>('register', { name, email, password });
    syncClient.resetSession();
    return user;
  },

  logout: async () => {
    await authRequest<null>('logout', {});
    syncClient.resetSession();
  },

  getCurrentUser: () => authRequest<User | null>('session'),

  listenToAuthState: (callback: (user: User | null, authorizationReady: boolean) => void): (() => void) => {
    let active = true;
    void authService.getCurrentUser().catch(() => null).then(user => {
      if (active) callback(user, true);
    });
    return () => { active = false; };
  },

  updateProfile: (user: User) => localRequest<User>('/api/membership/me', 'PATCH', { name: user.name, phone: user.phone, address: user.address }),

  getAllUsers: () => localRequest<User[]>('/api/membership/members'),

  getManagedUsers: () => localRequest<User[]>('/api/settings/users'),

  setUserRole: (uid: string, _email: string, role: AppRole): Promise<User> => localRequest<User>('/api/settings/users/' + encodeURIComponent(uid) + '/role', 'PATCH', { role }),

  deleteUser: (uid: string): Promise<null> => localRequest<null>('/api/settings/users/' + encodeURIComponent(uid), 'DELETE'),

  adminUpdateUser: (updatedUser: User): Promise<User> => localRequest<User>('/api/settings/users/' + encodeURIComponent(updatedUser.id), 'PATCH', {
    name: updatedUser.name, email: updatedUser.email, role: updatedUser.role === 'Administrator' ? 'administrator' : updatedUser.role === 'Manager' ? 'manager' : updatedUser.role === 'Editor' ? 'editor' : 'member',
  }),

  createAdminUser: async (email: string, password: string, name: string, role: AppRole): Promise<User> => {
    requireCredentialTransport();
    return localRequest<User>('/api/settings/users', 'POST', { email, password, name, role });
  },

  getPackages: () => localRequest<MembershipPackage[]>('/api/membership/plans'),

  createPackage: (pkg: MembershipPackage) => localRequest<MembershipPackage>('/api/membership/plans', 'POST', pkg),

  updatePackage: (pkg: MembershipPackage) => localRequest<MembershipPackage>('/api/membership/plans/' + pkg.id, 'PATCH', pkg),

  deletePackage: (id: string) => localRequest<null>('/api/membership/plans/' + id, 'DELETE'),
};
