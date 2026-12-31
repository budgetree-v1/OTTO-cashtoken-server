export enum UserRole {
  SUPERADMIN = 'superadmin',
  ADMIN = 'admin',
  USER = 'user',
}

export const isAdmin = (user?: { role?: string }): boolean =>
  user?.role === UserRole.ADMIN || user?.role === UserRole.SUPERADMIN;
