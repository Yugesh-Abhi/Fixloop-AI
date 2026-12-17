export const ROLE_META = {
  owner: { label: 'Owner', tone: 'violet' },
  admin: { label: 'Admin', tone: 'indigo' },
  engineer: { label: 'Engineer', tone: 'emerald' },
  viewer: { label: 'Viewer (Read-Only)', tone: 'neutral' },
};

export const PROVISIONING_META = {
  pending: { label: 'Pending Hindsight', tone: 'amber' },
  succeeded: { label: 'Provisioned', tone: 'emerald' },
  failed: { label: 'Provisioning Failed', tone: 'rose' },
};

export function getRoleMeta(role) {
  return ROLE_META[role] || { label: role || 'Member', tone: 'neutral' };
}

export function getProvisioningMeta(status) {
  return PROVISIONING_META[status] || { label: status || 'Pending', tone: 'amber' };
}
