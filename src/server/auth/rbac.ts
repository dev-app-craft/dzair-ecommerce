type Permission =
  | "orders:read"
  | "orders:write"
  | "orders:delete"
  | "products:read"
  | "products:write"
  | "customers:read"
  | "customers:write"
  | "shipping:read"
  | "shipping:write"
  | "marketing:read"
  | "marketing:write"
  | "reports:read"
  | "billing:read"
  | "billing:write"
  | "settings:read"
  | "settings:write"
  | "members:read"
  | "members:write";

export type RoleValue = "OWNER" | "ADMIN" | "AGENT" | "VIEWER";

const READ_ONLY = [
  "orders:read",
  "products:read",
  "customers:read",
  "shipping:read",
  "marketing:read",
  "reports:read",
  "settings:read",
] as const satisfies readonly Permission[];

const ROLE_PERMISSIONS: Record<RoleValue, ReadonlySet<Permission>> = {
  OWNER: new Set<Permission>([
    ...READ_ONLY,
    "orders:write",
    "orders:delete",
    "products:write",
    "customers:write",
    "shipping:write",
    "marketing:write",
    "billing:read",
    "billing:write",
    "settings:write",
    "members:read",
    "members:write",
  ]),
  ADMIN: new Set<Permission>([
    ...READ_ONLY,
    "orders:write",
    "orders:delete",
    "products:write",
    "customers:write",
    "shipping:write",
    "marketing:write",
    "billing:read",
    "settings:write",
    "members:read",
    "members:write",
  ]),
  AGENT: new Set<Permission>([
    "orders:read",
    "orders:write",
    "products:read",
    "customers:read",
    "shipping:read",
    "reports:read",
    "settings:read",
  ]),
  VIEWER: new Set<Permission>(READ_ONLY),
};

export function can(role: RoleValue, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function permissionsFor(role: RoleValue): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

export type { Permission };
