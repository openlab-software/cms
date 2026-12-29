/** Do menor para o maior: cada papel inclui os anteriores. */
export const ROLES = ['VIEWER', 'EDITOR', 'PUBLISHER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_NAMES: Record<Role, string> = {
  VIEWER: 'Leitor',
  EDITOR: 'Editor',
  PUBLISHER: 'Publicador',
  ADMIN: 'Administrador',
};
export const includesRole = (mine: Role, needed: Role) =>
  ROLES.indexOf(mine) >= ROLES.indexOf(needed);
/** 'ROLE_ADMIN' (gRPC) → 'ADMIN'; desconhecido vira o menor papel. */
export const roleFrom = (value: string): Role =>
  ROLES.find((role) => value === `ROLE_${role}`) ?? 'VIEWER';
