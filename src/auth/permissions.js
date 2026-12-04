// The permission grid shown on the admin Permissions tab. Keys match
// public.role_permissions.permission (DB-units/tables/role_permissions.sql).

export const ROLES = [
  { key: "TECHNICIAN", label: "Technician", hint: "Lab staff doing calibrations" },
  { key: "QA_REVIEWER", label: "QA Reviewer", hint: "Checks certificates" },
  { key: "LAB_MANAGER", label: "Lab Manager", hint: "Runs the lab" },
  { key: "ADMIN", label: "Admin", hint: "Owner / IT, manages staff accounts" },
];

export const ROLE_LABEL = Object.fromEntries(ROLES.map((r) => [r.key, r.label]));

export const PERMISSIONS = [
  {
    key: "view_data",
    label: "Sign in, look up companies / UUCs / masters",
    // Not stored: every active staff member has it.
    lockedOn: ROLES.map((r) => r.key),
    lockReason: "Every staff member can sign in and look things up.",
  },
  { key: "generate_certificates", label: "Fill bulk entries and generate certificate PDFs" },
  { key: "add_company_uuc", label: "Add new company / UUC" },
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

export const MIN_PASSWORD_LENGTH = 12;

/** A readable random password, e.g. for a new account or a reset. */
export function generatePassword(length = 14) {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}
