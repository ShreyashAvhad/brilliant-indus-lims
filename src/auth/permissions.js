// The permission grid shown on the admin Permissions tab. Keys match
// public.role_permissions.permission (DB-units/tables/role_permissions.sql).

export const ROLES = [
  { key: "TECHNICIAN", label: "Technician", hint: "Lab staff doing calibrations" },
  { key: "QA_REVIEWER", label: "QA Reviewer", hint: "Checks certificates" },
  { key: "LAB_MANAGER", label: "Lab Manager", hint: "Runs the lab" },
  { key: "ADMIN", label: "Admin", hint: "Owner / IT, manages staff accounts" },
];

export const ROLE_LABEL = Object.fromEntries(ROLES.map((r) => [r.key, r.label]));

// Only these roles may delete a company. Must match public.can_delete_company()
// in DB-units/policies/companies_add_delete.sql.
export const COMPANY_DELETE_ROLES = ["LAB_MANAGER", "ADMIN"];

export const PERMISSIONS = [
  {
    key: "view_data",
    label: "Sign in, look up companies / UUCs / masters",
    // Not stored: every active staff member has it.
    lockedOn: ROLES.map((r) => r.key),
    lockReason: "Every staff member can sign in and look things up.",
  },
  { key: "generate_certificates", label: "Fill bulk entries and generate certificate PDFs" },
  {
    key: "add_company",
    label: "Add new company",
    // Not stored: every active staff member can (DB-units/policies/companies_add_delete.sql).
    lockedOn: ROLES.map((r) => r.key),
    lockReason: "Every staff member can add a company.",
  },
  {
    key: "delete_company",
    label: "Delete a company",
    // Not stored: fixed to these roles in the database (DB-units/policies/companies_add_delete.sql).
    lockedOn: COMPANY_DELETE_ROLES,
    lockedOff: true,
    lockReason: "Only Lab Managers and Admins can delete a company.",
  },
  { key: "add_company_uuc", label: "Add new UUC instrument" },
  { key: "add_master", label: "Add new master instrument" },
  {
    key: "approve_certificates",
    label: "Approve certificates",
    note: "Takes effect once certificates are saved in the app.",
  },
  {
    key: "manage_staff",
    label: "Add staff, set roles, deactivate, reset passwords",
    lockedOn: ["ADMIN"],
    lockReason: "Admin always keeps this, so nobody can lock everyone out.",
  },
];

/**
 * May the signed-in person do `permission`? `access` is what my_access() returned.
 * - view_data and add_company: every active staff member.
 * - delete_company: Lab Managers and Admins only (by role, not the grid).
 * - anything else: what the permission grid gives their roles.
 * With staff login off there is nobody signed in: everything but managing staff
 * and deleting companies stays open, as before.
 */
export function canDo(access, permission, staffLoginEnabled = true) {
  if (!staffLoginEnabled) return permission !== "manage_staff" && permission !== "delete_company";
  if (!access || access.active === false) return false;
  if (permission === "view_data" || permission === "add_company") return true;
  if (permission === "delete_company") {
    return (access.roles || []).some((role) => COMPANY_DELETE_ROLES.includes(role));
  }
  return Boolean(access.permissions?.includes(permission));
}

export const MIN_PASSWORD_LENGTH = 12;

/** A readable random password, e.g. for a new account or a reset. */
export function generatePassword(length = 14) {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}
