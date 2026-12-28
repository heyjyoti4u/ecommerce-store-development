export type Role = 'customer' | 'staff' | 'admin' | 'owner'
export type Permission = 'metrics:read' | 'jobs:read' | 'jobs:retry'

const permissions: Record<Role, readonly Permission[]> = {
  customer: [],
  staff: ['metrics:read'],
  admin: ['metrics:read', 'jobs:read', 'jobs:retry'],
  owner: ['metrics:read', 'jobs:read', 'jobs:retry'],
}

export const can = (role: Role, permission: Permission) => permissions[role]?.includes(permission) ?? false
